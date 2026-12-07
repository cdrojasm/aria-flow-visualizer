import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Real alert-history import through nginx: resumable upload (only the missing
// parts travel after an interruption), checkpointed processing that pauses
// and resumes, invalid rows reported, the alerts visible in the history, and
// undo removing exactly them. No API request is mocked.

test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const email = process.env.E2E_MANAGER_EMAIL;
const password = process.env.E2E_MANAGER_PASSWORD;

const HEADER = [
  "eventid",
  "eventtype",
  "channel",
  "integrationpoint",
  "amount_value",
  "customerid",
  "fecha_transaccion",
  "reviewstatus_first",
  "marcacion_final",
  "tipo",
  "fecha_primer_marcacion",
  "fecha_ultima_marcacion",
  "razon_marcacion",
  "transacciones_json",
];
const ROWS = 2_400;
const BAD_ROWS = new Set([7, 1_301]);
// ~4.6 KB per row -> ~11 MB, three 5 MiB parts.
const PADDING = "x".repeat(4_300);

function day(offsetDays: number): string {
  const d = new Date(Date.now() - offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function buildCsv(prefix: string): Buffer {
  const date = day(12);
  const lines = [HEADER.join(",")];
  for (let i = 1; i <= ROWS; i += 1) {
    const first = ["no-risk", "risk", "risk-suspected"][i % 3];
    const history = JSON.stringify([
      JSON.stringify({ eventtime: `${day(40)} 09:00:00`, amount_value: 5, pad: PADDING }),
    ]).replaceAll('"', '""');
    lines.push(
      [
        `${prefix}-${i}`,
        "paymentRT",
        "GL",
        "E2E",
        String(1000 + i),
        `${prefix}-C${i % 50}`,
        BAD_ROWS.has(i) ? "no-es-fecha" : `${date} 10:${String(i % 60).padStart(2, "0")}:00.000`,
        first,
        i % 2 ? "risk" : "no-risk",
        i % 2 ? "Fraude" : "NoFraude",
        `${date} 11:00:00.000`,
        `${date} 12:00:00.000`,
        "[E2E]",
        `"${history}"`,
      ].join(","),
    );
  }
  return Buffer.from(lines.join("\n") + "\n", "utf-8");
}

async function login(request: APIRequestContext): Promise<string> {
  const response = await request.post(`${baseURL}/api/v0/auth/login`, {
    data: { email, password },
  });
  expect(response.ok(), response.ok() ? "" : await response.text()).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

async function openHistory(page: Page, accessToken: string) {
  await page.addInitScript(
    (value) => localStorage.setItem("aria.auth.accessToken", value),
    accessToken,
  );
  await page.goto("/historico-fraude");
  await expect(page.getByTestId("open-alert-history-import")).toBeVisible();
}

type ImportRecord = {
  id: string;
  status: string;
  rows_read: number;
  total_parts: number;
  part_size_bytes: number;
  received_parts: number[] | null;
  counters: { created: number; invalid: number; deleted: number; reviewed: number };
};

async function getImport(request: APIRequestContext, token: string, id: string) {
  const res = await request.get(`${baseURL}/api/v0/alert-history-imports/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok(), res.ok() ? "" : await res.text()).toBeTruthy();
  return (await res.json()) as ImportRecord;
}

async function historyHas(
  request: APIRequestContext,
  token: string,
  eventIds: string[],
): Promise<number> {
  const from = `${day(13)}T00:00:00Z`;
  const to = `${day(11)}T00:00:00Z`;
  const seen = new Set<string>();
  let cursor: string | null = null;
  for (let page = 0; page < 60; page += 1) {
    const params = new URLSearchParams({ from, to, limit: "200" });
    if (cursor) params.set("cursor", cursor);
    const res = await request.get(`${baseURL}/api/v0/alerts/history?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.ok(), res.ok() ? "" : await res.text()).toBeTruthy();
    const body = (await res.json()) as {
      items: { event_id: string }[];
      next_cursor: string | null;
    };
    for (const item of body.items) seen.add(item.event_id);
    cursor = body.next_cursor;
    if (!cursor) break;
  }
  return eventIds.filter((id) => seen.has(id)).length;
}

test("importación de histórico: retoma la subida, pausa, reanuda y se deshace", async ({
  page,
  request,
}) => {
  test.skip(!email || !password, "El runner local debe proporcionar un manager efímero.");
  const token = await login(request);
  const headers = { Authorization: `Bearer ${token}` };
  const prefix = `E2E-HIST-${Date.now()}`;
  const csv = buildCsv(prefix);
  const filename = `${prefix}.csv`;

  // An earlier browser session that got through part 1 and was interrupted.
  const created = await request.post(`${baseURL}/api/v0/alert-history-imports`, {
    headers,
    data: { filename, total_size_bytes: csv.byteLength },
  });
  expect(created.status(), await created.text()).toBe(201);
  const record = (await created.json()) as ImportRecord;
  expect(record.total_parts).toBe(3);
  const part1 = await request.put(`${baseURL}/api/v0/alert-history-imports/${record.id}/parts/1`, {
    headers: { ...headers, "Content-Type": "application/octet-stream" },
    data: csv.subarray(0, record.part_size_bytes),
  });
  expect(part1.status(), await part1.text()).toBe(204);
  expect((await getImport(request, token, record.id)).received_parts).toEqual([1]);

  // Resume from the browser: pick the interrupted import, choose the file again.
  const sentParts: string[] = [];
  page.on("request", (req) => {
    if (
      req.method() === "PUT" &&
      req.url().includes(`/alert-history-imports/${record.id}/parts/`)
    ) {
      sentParts.push(req.url().split("/parts/")[1]);
    }
  });
  await openHistory(page, token);
  await page.getByTestId("open-alert-history-import").click();
  const dialog = page.getByTestId("alert-history-import-dialog");
  await expect(dialog).toBeVisible();
  await dialog
    .getByTestId("alert-history-import-list")
    .locator("li", { hasText: filename })
    .getByRole("button", { name: "Ver" })
    .click();
  await dialog.getByTestId("alert-history-import-file").setInputFiles({
    name: filename,
    mimeType: "text/csv",
    buffer: csv,
  });
  await dialog.getByTestId("alert-history-import-confirm").fill("IMPORTAR");
  await dialog.getByTestId("alert-history-import-upload").click();

  const state = dialog.getByTestId("alert-history-import-state");
  await expect(state).toHaveAttribute("data-status", /queued|running/, { timeout: 60_000 });
  expect(sentParts.sort()).toEqual(["2", "3"]);

  // Pause mid-way (after the first saved batch): the worker stops at its
  // next batch boundary. A pause asked while still queued is obeyed before
  // the first row - also correct, but not what this step checks.
  await expect
    .poll(async () => (await getImport(request, token, record.id)).rows_read, {
      timeout: 120_000,
      intervals: [250, 500, 1_000],
    })
    .toBeGreaterThan(0);
  await dialog.getByTestId("alert-history-import-pause").click();
  await expect(state).toHaveAttribute("data-status", "paused", { timeout: 120_000 });
  const paused = await getImport(request, token, record.id);
  expect(paused.rows_read).toBeGreaterThan(0);
  expect(paused.rows_read).toBeLessThan(ROWS);
  expect(paused.rows_read % 200).toBe(0);

  await dialog.getByTestId("alert-history-import-resume").click();
  await expect(state).toHaveAttribute("data-status", "succeeded", { timeout: 480_000 });
  const done = await getImport(request, token, record.id);
  expect(done.rows_read).toBe(ROWS);
  expect(done.counters.created).toBe(ROWS - BAD_ROWS.size);
  expect(done.counters.invalid).toBe(BAD_ROWS.size);
  expect(done.counters.reviewed).toBe(ROWS - BAD_ROWS.size);
  await expect(dialog.getByTestId("alert-history-import-invalid")).toHaveText(
    String(BAD_ROWS.size),
  );

  const sample = [`${prefix}-1`, `${prefix}-2`, `${prefix}-1300`, `${prefix}-${ROWS}`];
  await expect.poll(() => historyHas(request, token, sample), { timeout: 60_000 }).toBe(4);
  expect(await historyHas(request, token, [`${prefix}-7`])).toBe(0);

  // Undo removes exactly what this import created.
  await dialog.getByTestId("alert-history-import-undo").click();
  await expect(state).toHaveAttribute("data-status", "undone", { timeout: 480_000 });
  const undone = await getImport(request, token, record.id);
  expect(undone.counters.deleted).toBe(ROWS - BAD_ROWS.size);
  await expect.poll(() => historyHas(request, token, sample), { timeout: 60_000 }).toBe(0);
});
