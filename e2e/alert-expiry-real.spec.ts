import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Alert expiry, real API through nginx: a real escalated alert nobody attends
// is flagged overdue by the periodic sweep (visible in /cola), then closed
// automatically with an explicit reason, leaving its fraud mark untouched.
// The limits are the manager's real Configuración -> Operación fields, saved
// through the UI; the beat sweep runs every 2 minutes, so this takes minutes.

test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const managerEmail = process.env.E2E_MANAGER_EMAIL;
const managerPassword = process.env.E2E_MANAGER_PASSWORD;
const workflowTimeoutMs = Number(process.env.E2E_WORKFLOW_TIMEOUT ?? "540") * 1000;

// Short enough to observe, with the auto-close well after the overdue flag so
// one 2-minute sweep tick cannot skip the overdue stage. Stuck limits stay off
// so the test never closes other work in flight.
const OVERDUE_MINUTES = 1;
const AUTO_CLOSE_MINUTES = 5;

type Settings = Record<string, unknown>;
type Expiry = {
  overdue_at: string | null;
  overdue_after_minutes: number | null;
  auto_closed_at: string | null;
  auto_close_reason: string | null;
  previous_status: string | null;
} | null;
type Detail = {
  status: string;
  expiry: Expiry;
  analyst_resolution: unknown;
};

async function login(request: APIRequestContext, email: string, password: string) {
  const response = await request.post(`${baseURL}/api/v0/auth/login`, {
    data: { email, password },
  });
  expect(response.ok(), response.ok() ? "" : await response.text()).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

async function openAs(page: Page, accessToken: string, path: string) {
  await page.addInitScript(
    (tokenValue) => localStorage.setItem("aria.auth.accessToken", tokenValue),
    accessToken,
  );
  await page.goto(path);
}

test("vencimiento real: umbrales desde la UI, alerta vencida en la cola y autocierre con motivo", async ({
  page,
  request,
}) => {
  test.skip(!managerEmail || !managerPassword, "Configura E2E_MANAGER_EMAIL/PASSWORD.");

  const token = await login(request, managerEmail!, managerPassword!);
  const headers = { Authorization: `Bearer ${token}` };
  const getSettings = async () => {
    const response = await request.get(`${baseURL}/api/v0/operational-settings`, { headers });
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as Settings;
  };
  const original = await getSettings();
  const detail = async (alertId: string) => {
    const response = await request.get(`${baseURL}/api/v0/analyst-queue/${alertId}`, { headers });
    return response.ok() ? ((await response.json()) as Detail) : null;
  };

  try {
    // Analysts on and the voicebot off, so the velocity event escalates; the
    // agent stays on. The expiry limits themselves are saved from the UI below.
    const forE2E = {
      ...original,
      agent_enabled: true,
      analyst_enabled: true,
      voicebot_enabled: false,
      escalated_overdue_minutes: 0,
      escalated_auto_close_minutes: 0,
      stuck_overdue_minutes: 0,
      stuck_auto_close_minutes: 0,
    };
    const prepared = await request.put(`${baseURL}/api/v0/operational-settings`, {
      headers,
      data: { settings: forE2E, changed_by: "e2e-alert-expiry" },
    });
    expect(prepared.ok(), await prepared.text()).toBeTruthy();

    const now = new Date();
    const iso = (offsetMinutes: number) =>
      new Date(now.getTime() - offsetMinutes * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
    const prior = [185000, 240000, 315000, 410000].map((amount, index) => ({
      event_time: iso(2 * (index + 1)),
      amount,
      channel: "PSE",
      beneficiary_id: "90123456789",
      status: "approved",
    }));
    const unique = `${Date.now()}`;
    const started = await request.post(`${baseURL}/api/v0/alerts/test`, {
      headers,
      data: {
        event: {
          eventid: `EXPIRY-${unique}`,
          eventtype: "transferencia",
          customerid: `1${unique.slice(-9)}`,
          channel: "web",
          amount_value: 520000,
          fecha_transaccion: iso(0),
          integrationpoint: "PSE",
          triggered_rules:
            "VELOCITY_03: 5 transacciones en los últimos 10 minutos, incluida la actual",
          transactionid: `TX-${unique}`,
          deviceid: `DEV-${unique}`,
          counterpartyentityid_encrypted: "90123456789",
          biocatch_isMobileRat: "false",
          biocatch_isEmulator: "false",
          biocatch_isRat: "false",
          biocatch_isBot: "false",
          transacciones_json: JSON.stringify(prior),
        },
      },
    });
    expect(started.status(), await started.text()).toBe(202);
    const { alert_id: alertId } = (await started.json()) as { alert_id: string };
    const shortId = alertId.slice(0, 8);

    await expect
      .poll(async () => (await detail(alertId))?.status ?? "pending", {
        timeout: workflowTimeoutMs,
        intervals: [2_000],
      })
      .toBe("ESCALATED");

    // The limits are set from the Operación tab, like a manager would.
    await openAs(page, token, "/configuracion");
    await page.getByRole("button", { name: "Operación (inmediata)" }).click();
    const section = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Vencimiento de alertas" }) });
    await expect(section).toBeVisible();
    await section.getByLabel("Escaladas: marcar vencida").fill(String(OVERDUE_MINUTES));
    await section.getByLabel("Escaladas: autocierre").fill(String(AUTO_CLOSE_MINUTES));
    // Invalid pair: the save button stays disabled until it is consistent.
    await section.getByLabel("Atascadas: marcar vencida").fill("30");
    await section.getByLabel("Atascadas: autocierre").fill("10");
    await expect(page.getByTestId("expiry-errors")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar y aplicar" })).toBeDisabled();
    await section.getByLabel("Atascadas: marcar vencida").fill("0");
    await section.getByLabel("Atascadas: autocierre").fill("0");
    await expect(page.getByTestId("expiry-errors")).toHaveCount(0);
    await page.getByRole("button", { name: "Guardar y aplicar" }).click();
    await expect
      .poll(async () => {
        const saved = await getSettings();
        return [saved.escalated_overdue_minutes, saved.escalated_auto_close_minutes];
      })
      .toEqual([OVERDUE_MINUTES, AUTO_CLOSE_MINUTES]);

    // 1) Flagged overdue by the periodic sweep, still escalated and open.
    await expect
      .poll(async () => (await detail(alertId))?.expiry?.overdue_at ?? null, {
        timeout: 5 * 60_000,
        intervals: [5_000],
        message: "el barrido de vencimiento no marcó la alerta como vencida",
      })
      .not.toBeNull();
    const overdue = (await detail(alertId))!;
    expect(overdue.status).toBe("ESCALATED");
    expect(overdue.expiry?.overdue_after_minutes).toBe(OVERDUE_MINUTES);

    const queue = await request.get(`${baseURL}/api/v0/analyst-queue`, { headers });
    const queueRows = (await queue.json()) as { alert_id: string; expiry: Expiry }[];
    expect(queueRows.find((row) => row.alert_id === alertId)?.expiry?.overdue_at).toBeTruthy();
    // Overdue alerts are listed before the ones still within their limit.
    const flags = queueRows.map((row) => Boolean(row.expiry?.overdue_at));
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));

    await openAs(page, token, "/cola");
    const row = page.getByRole("row").filter({ hasText: shortId });
    await expect(row.getByTestId("alert-overdue-badge")).toBeVisible();
    await expect(page.getByTestId("overdue-count").first()).toContainText(/vencida/);

    // 2) Closed automatically with an explicit reason; mark untouched, no
    // analyst resolution invented.
    await expect
      .poll(async () => (await detail(alertId))?.status ?? "pending", {
        timeout: 8 * 60_000,
        intervals: [5_000],
        message: "el barrido de vencimiento no autocerró la alerta",
      })
      .toBe("CLOSED");
    const closed = (await detail(alertId))!;
    expect(closed.expiry?.auto_close_reason).toBe("escalated_unattended");
    expect(closed.expiry?.previous_status).toBe("ESCALATED");
    expect(closed.expiry?.auto_closed_at).toBeTruthy();
    expect(closed.analyst_resolution).toBeNull();

    await openAs(page, token, `/alerta/${alertId}`);
    await expect(page.getByTestId("alert-auto-closed")).toContainText(
      "Autocerrada por vencimiento",
    );
    await expect(page.getByTestId("alert-auto-closed")).toContainText(
      "la marca de fraude no cambió",
    );

    // It left the analyst queue.
    const after = await request.get(`${baseURL}/api/v0/analyst-queue`, { headers });
    const afterIds = ((await after.json()) as { alert_id: string }[]).map((r) => r.alert_id);
    expect(afterIds).not.toContain(alertId);

    // The manager's change is in the settings history.
    const history = await request.get(`${baseURL}/api/v0/operational-settings/history?limit=10`, {
      headers,
    });
    const paths = ((await history.json()) as { changes: { path: string }[] }[]).flatMap((c) =>
      c.changes.map((change) => change.path),
    );
    expect(paths).toContain("escalated_auto_close_minutes");
  } finally {
    const restored = await request.put(`${baseURL}/api/v0/operational-settings`, {
      headers,
      data: { settings: original, changed_by: "e2e-alert-expiry-restore" },
    });
    expect(
      restored.ok(),
      `restauración de OperationalSettings: ${await restored.text()}`,
    ).toBeTruthy();
  }
});
