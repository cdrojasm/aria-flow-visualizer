import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

// A test run is an experiment: its cases stay in Testing and never reach the
// operational numbers (dashboard/monitor rollups, live funnel, analyst queue,
// fraud history). Real API, real dataset, real workers; nothing is mocked.
test.setTimeout(600_000);

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const datasetName = process.env.E2E_ISOLATION_DATASET ?? "Muestra_total_ARIA_JUl_head5";
const EXPERIMENT_ORIGINS = ["test_run", "optimizer_evaluation"];

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function api(
  request: APIRequestContext,
  token: string,
  method: string,
  path: string,
  data?: unknown,
) {
  const response = await request.fetch(`${baseURL}/api/v0${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
  return response.status() === 204 ? null : ((await response.json()) as Json);
}

function rangeQuery(from: string, to: string) {
  return `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}

// Operational alerts that arrived in [from, to): the fraud history lists only
// those, so it is the independent count the dashboard must agree with.
async function operationalArrivals(
  request: APIRequestContext,
  token: string,
  from: string,
  to: string,
) {
  const ids: string[] = [];
  let cursor: string | null = null;
  do {
    const page: Json = await api(
      request,
      token,
      "GET",
      `/alerts/history?${rangeQuery(from, to)}&limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
    );
    ids.push(...page.items.map((item: Json) => item.alert_id));
    cursor = page.next_cursor;
  } while (cursor);
  return ids;
}

function experimentBuckets(overview: Json) {
  return (overview.distributions?.origin ?? []).filter((bucket: Json) =>
    EXPERIMENT_ORIGINS.includes(bucket.value),
  );
}

test("un test run no cambia los conteos del dashboard ni aparece en la operación", async ({
  page,
  request,
}) => {
  const email = process.env.E2E_MANAGER_EMAIL;
  const password = process.env.E2E_MANAGER_PASSWORD;
  test.skip(!email || !password, "Local E2E runner supplies temporary manager credentials.");
  const login = await request.post(`${baseURL}/api/v0/auth/login`, { data: { email, password } });
  expect(login.status(), await login.text()).toBe(200);
  const token = ((await login.json()) as Json).access_token as string;

  expect((await api(request, token, "GET", `/datasets/${datasetName}/summary`))!.status).toBe(
    "READY",
  );
  const active = (await api(request, token, "GET", "/configurations/active"))!;
  const configuration = (await api(request, token, "POST", "/configurations", {
    name: `E2E aislamiento test run ${randomUUID()}`,
    description: "Configuración inactiva para comprobar que un test run no toca la operación.",
    general: active.general,
    infra: active.infra,
    test: active.test,
    segments: {},
  }))!;

  // The window starts at the current hour, so every hour slot the rollups
  // count is inside it for both reads.
  const windowStart = new Date();
  windowStart.setMinutes(0, 0, 0);
  const from = windowStart.toISOString();
  const beforeAt = new Date().toISOString();
  const before = (await api(
    request,
    token,
    "GET",
    `/metrics/overview?${rangeQuery(from, beforeAt)}`,
  ))!;
  expect(experimentBuckets(before)).toEqual([]);

  const started = (await api(request, token, "POST", "/test-runs", {
    name: `E2E aislamiento ${randomUUID().slice(0, 8)}`,
    dataset_name: datasetName,
    sample_size: 2,
    config: {
      max_feedback_iterations: 0,
      configuration_ref: {
        configuration_id: configuration.configuration_id,
        version: configuration.version,
      },
    },
  }))!;
  expect(started.dispatched_count).toBe(2);
  const runId = started.test_run_id as string;

  try {
    // While it runs: its cases are never in the in-process list, the queue
    // or the live funnel's lists.
    let run: Json = (await api(request, token, "GET", `/test-runs/${runId}`))!;
    await expect
      .poll(
        async () => {
          run = (await api(request, token, "GET", `/test-runs/${runId}`))!;
          const caseIds = new Set<string>(run.cases.map((c: Json) => c.alert_id));
          const inProcess = (await api(
            request,
            token,
            "GET",
            "/analyst-queue/in-process",
          )) as unknown as Json[];
          const queue = (await api(request, token, "GET", "/analyst-queue")) as unknown as Json[];
          expect(inProcess.filter((a) => caseIds.has(a.alert_id))).toEqual([]);
          expect(queue.filter((a) => caseIds.has(a.alert_id))).toEqual([]);
          return run.status;
        },
        { timeout: 540_000, intervals: [2_000, 3_000] },
      )
      .toMatch(/COMPLETED|SUCCEEDED|FAILED/);
    const caseIds: string[] = run.cases.map((c: Json) => c.alert_id);
    expect(caseIds).toHaveLength(2);

    // Testing still has the run's own numbers.
    expect(run.total).toBe(2);

    // Dashboard: the counts moved only by the operational alerts that
    // arrived meanwhile (simulator/manual traffic, if any) - never by the run.
    await expect
      .poll(
        async () => {
          const afterAt = new Date().toISOString();
          const after = (await api(
            request,
            token,
            "GET",
            `/metrics/overview?${rangeQuery(from, afterAt)}`,
          ))!;
          const arrivals = await operationalArrivals(request, token, beforeAt, afterAt);
          expect(arrivals.filter((id) => caseIds.includes(id))).toEqual([]);
          expect(experimentBuckets(after)).toEqual([]);
          return after.totals.alerts - before.totals.alerts - arrivals.length;
        },
        { timeout: 60_000, intervals: [2_000] },
      )
      .toBe(0);

    // The case alerts are nowhere in the fraud history of the day.
    const history = await operationalArrivals(request, token, from, new Date().toISOString());
    expect(history.filter((id) => caseIds.includes(id))).toEqual([]);

    // And the dashboard page shows no test-run origin in its tables.
    await page.addInitScript(
      (value) => localStorage.setItem("aria.auth.accessToken", value),
      token,
    );
    await page.goto(`${baseURL}/dashboard`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Por dimensión" }).click();
    await expect(page.getByRole("table").first()).toBeVisible();
    await expect(page.getByRole("cell", { name: /^(test_run|optimizer_evaluation)$/ })).toHaveCount(
      0,
    );
  } finally {
    // Deleting the finished run must not change the dashboard either.
    const beforeDeleteAt = new Date().toISOString();
    const beforeDelete = (await api(
      request,
      token,
      "GET",
      `/metrics/overview?${rangeQuery(from, beforeDeleteAt)}`,
    ))!;
    await api(request, token, "DELETE", "/test-runs", { test_run_ids: [runId] });
    const afterDeleteAt = new Date().toISOString();
    const afterDelete = (await api(
      request,
      token,
      "GET",
      `/metrics/overview?${rangeQuery(from, afterDeleteAt)}`,
    ))!;
    const arrivals = await operationalArrivals(request, token, beforeDeleteAt, afterDeleteAt);
    expect(afterDelete.totals.alerts - beforeDelete.totals.alerts).toBe(arrivals.length);
    expect(experimentBuckets(afterDelete)).toEqual([]);
  }
});
