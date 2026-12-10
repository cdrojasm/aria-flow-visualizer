import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * PENDIENTES 17.1 / 17.4 / 17.7 por nginx, con datos reales (sin mocks):
 * - un test run sin muestra sobre un dataset grande se rechaza (422) con un
 *   mensaje en español que pide indicar la muestra;
 * - un run muestreado sobre ese dataset (leído en streaming) termina en
 *   COMPLETED y la tabla muestra la columna «Resultado» (success/failed con
 *   fallidos/total);
 * - «Repetir» (nuevo intento) reenvía el sample_size del run original y el
 *   reintento corre la misma muestra, no el dataset completo.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const channelManagerEmail = process.env.E2E_CHANNEL_MANAGER_EMAIL;
const channelManagerPassword = process.env.E2E_CHANNEL_MANAGER_PASSWORD;
const workflowTimeoutMs = Number(process.env.E2E_WORKFLOW_TIMEOUT ?? "540") * 1000;
// Above the API's default TEST_RUN_MAX_UNSAMPLED_ROWS (1000).
const BIG_DATASET_ROWS = 1_005;
const LONG_VALUE = `e2e-long-${"x".repeat(520)}`;
const FIXTURE = resolve(process.cwd(), "e2e/fixtures/muestra_total_aria_head5.csv");

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const datasetName = `E2E_retry_sample_${randomUUID().slice(0, 8)}`;
const runName = `E2E muestra ${datasetName}`;
const runIds: string[] = [];
let token = "";

function headers() {
  return { Authorization: `Bearer ${token}` };
}

async function api(request: APIRequestContext, method: string, path: string, data?: unknown) {
  const response = await request.fetch(`${baseURL}/api/v0${path}`, {
    method,
    headers: headers(),
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
  return response.status() === 204 ? undefined : ((await response.json()) as Json);
}

function bigDataset(): Buffer {
  const [header, ...rows] = readFileSync(FIXTURE, "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const columns = header.split(",");
  const longValueIndex = columns.indexOf("deviceid");
  // Every row carries the long value: the run samples one case, any of them.
  const longRows = rows.map((row) => {
    const cells = row.split(",");
    cells[longValueIndex] = LONG_VALUE;
    return cells.join(",");
  });
  const body = Array.from({ length: BIG_DATASET_ROWS }, (_, i) => longRows[i % longRows.length]);
  return Buffer.from(`${header}\n${body.join("\n")}\n`, "utf8");
}

async function waitForRunFinished(request: APIRequestContext, runId: string) {
  await expect
    .poll(async () => (await api(request, "GET", `/test-runs/${runId}`))!.status, {
      timeout: workflowTimeoutMs,
      intervals: [2_000, 5_000],
    })
    .toMatch(/COMPLETED|FAILED/);
}

async function openTesting(page: Page) {
  await page.addInitScript(
    (value) => window.localStorage.setItem("aria.auth.accessToken", value),
    token,
  );
  await page.goto("/testing");
}

test.beforeAll(async ({ request }) => {
  test.skip(
    !channelManagerEmail || !channelManagerPassword,
    "Define E2E_CHANNEL_MANAGER_EMAIL/PASSWORD (Testing lo opera el channel manager).",
  );
  const login = await request.post(`${baseURL}/api/v0/auth/login`, {
    data: { email: channelManagerEmail, password: channelManagerPassword },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  token = ((await login.json()) as { access_token: string }).access_token;

  const upload = await request.post(`${baseURL}/api/v0/datasets`, {
    headers: headers(),
    multipart: {
      file: { name: `${datasetName}.csv`, mimeType: "text/csv", buffer: bigDataset() },
    },
  });
  expect([200, 201, 202], await upload.text()).toContain(upload.status());
  await expect
    .poll(
      async () => {
        const response = await request.get(`${baseURL}/api/v0/datasets/${datasetName}/summary`, {
          headers: headers(),
        });
        return response.ok() ? ((await response.json()) as Json).status : "PENDING";
      },
      { timeout: 180_000, intervals: [2_000] },
    )
    .toBe("READY");
});

test.afterAll(async ({ request }) => {
  if (!token) return;
  if (runIds.length) {
    await request.fetch(`${baseURL}/api/v0/test-runs`, {
      method: "DELETE",
      headers: headers(),
      data: { test_run_ids: runIds },
    });
  }
  await request.delete(`${baseURL}/api/v0/datasets/${datasetName}`, { headers: headers() });
});

test("un run sin muestra sobre un dataset grande se rechaza con un mensaje accionable", async ({
  request,
}) => {
  const response = await request.post(`${baseURL}/api/v0/test-runs`, {
    headers: headers(),
    data: { name: `${runName} sin muestra`, dataset_name: datasetName },
  });

  expect(response.status(), await response.text()).toBe(422);
  const { detail } = (await response.json()) as { detail: string };
  expect(detail).toContain(datasetName);
  expect(detail).toMatch(/muestra/i);

  const runs = (await api(request, "GET", "/test-runs")) as unknown as Json[];
  expect(runs.some((run) => run.name === `${runName} sin muestra`)).toBe(false);
});

test("el run muestreado termina COMPLETED, muestra su resultado y «Repetir» reenvía la muestra", async ({
  page,
  request,
}) => {
  const started = (await api(request, "POST", "/test-runs", {
    name: runName,
    dataset_name: datasetName,
    sample_size: 1,
    config: { max_feedback_iterations: 1 },
  }))!;
  expect(started.dispatched_count).toBe(1);
  runIds.push(started.test_run_id);
  await waitForRunFinished(request, started.test_run_id);

  const runs = (await api(request, "GET", "/test-runs")) as unknown as Json[];
  const original = runs.find((run) => run.id === started.test_run_id)!;
  expect(original.status).toBe("COMPLETED");
  expect(original.sample_size).toBe(1);
  expect(original.sample_distribution).toBeNull();
  expect(original.total).toBe(1);
  expect(original.failed + original.succeeded).toBe(1);
  expect(original.result).toBe(original.failed > 0 ? "failed" : "success");

  await openTesting(page);
  const table = page.getByRole("table").first();
  await expect(table.getByRole("columnheader", { name: /Resultado/ })).toBeVisible();
  const row = table.getByRole("row").filter({ hasText: runName }).first();
  await expect(row).toContainText("COMPLETED");
  await expect(row.getByTestId("test-run-result")).toHaveText(
    `${original.result} · ${original.failed}/1 fallidos`,
  );

  // The result filter narrows the table to runs with that result.
  await page.getByLabel("Filtrar por resultado").selectOption(original.result);
  await expect(table.getByRole("row").filter({ hasText: runName }).first()).toBeVisible();
  await page.getByLabel("Filtrar por resultado").selectOption("");

  const retryRequest = page.waitForRequest(
    (req) => req.url().endsWith("/api/v0/test-runs") && req.method() === "POST",
  );
  const retryResponse = page.waitForResponse(
    (res) => res.url().endsWith("/api/v0/test-runs") && res.request().method() === "POST",
  );
  await row.getByRole("button", { name: "Repetir" }).click();
  const body = (await retryRequest).postDataJSON() as Json;
  expect(body.sample_size).toBe(1);
  expect(body).not.toHaveProperty("sample_distribution");
  const retried = (await (await retryResponse).json()) as Json;
  runIds.push(retried.test_run_id);
  // The retry reproduces the sample: 1 case, not the 1.005 rows of the dataset.
  expect(retried.dispatched_count).toBe(1);

  await expect(page).toHaveURL(new RegExp(`/testing/${retried.test_run_id}$`));
  await expect(page.getByText("Muestra:")).toBeVisible();
  await expect(page.getByText("1 casos")).toBeVisible();
  const retriedRun = (await api(request, "GET", `/test-runs/${retried.test_run_id}`))!;
  expect(retriedRun.total).toBe(1);
  expect(retriedRun.sample_size).toBe(1);

  await waitForRunFinished(request, retried.test_run_id);
  const finished = (await api(request, "GET", `/test-runs/${retried.test_run_id}`))!;
  expect(finished.status).toBe("COMPLETED");
  expect(finished.result).toBe(finished.failed > 0 ? "failed" : "success");
  await page.reload();
  await expect(page.getByTestId("test-run-result")).toHaveText(
    `${finished.result} · ${finished.failed}/1 fallidos`,
  );
  const detailTabs = page.getByRole("tablist");
  await expect(detailTabs.getByRole("tab", { name: "Avance de casos" })).toBeVisible();
  const hasClassificationMetrics = Boolean(
    finished.analyst_agreement_metrics || finished.ground_truth_metrics,
  );
  const classificationTab = detailTabs.getByRole("tab", { name: "Resultados de clasificación" });
  await expect(classificationTab).toHaveCount(hasClassificationMetrics ? 1 : 0);
  if (hasClassificationMetrics) {
    await classificationTab.click();
    await expect(page.getByRole("tabpanel", { name: "Resultados de clasificación" })).toBeVisible();
  }
  await detailTabs.getByRole("tab", { name: "Avance de casos" }).click();
  const cases = page.getByRole("tabpanel", { name: "Avance de casos" }).getByRole("table");
  const firstCase = cases.getByRole("row").nth(1);
  await expect(firstCase).toBeVisible();
  await firstCase.click();
  await page.getByRole("tab", { name: "JSON completo" }).click();
  // Only the first levels of the tree start open; the long value sits deeper.
  await page
    .locator("details")
    .evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLDetailsElement).open = true)));
  await expect(page.getByTitle(LONG_VALUE).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar valor completo" }).first()).toBeVisible();
});
