import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/* Filtros contra la API real (backend docs/FILTROS.md), sin mocks:
   1. un manager crea un filtro sobre el campo con rol `channel` desde
      Configuración → Filtros (editor por pasos con vista previa);
   2. llega una alerta nueva con ese canal y el filtro la cuenta:
      aparece en el Dashboard («Por filtro» y la barra), en la columna del
      Histórico con su etiqueta y en la vista En proceso;
   3. el esquema no puede re-mapear ese campo mientras el filtro está activo
      (409 en español que nombra el filtro);
   4. limpieza: el filtro se desactiva (máximo 8 activos). */

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const email = process.env.E2E_FILTROS_EMAIL;
const password = process.env.E2E_FILTROS_PASSWORD;
const bootstrapToken = process.env.E2E_BOOTSTRAP_TOKEN;
const stamp = Date.now();
const filtroName = `E2E Canal ${stamp}`;
const channelCode = `E2EF${String(stamp).slice(-6)}`;
const channelLabel = `Canal E2E ${String(stamp).slice(-6)}`;

let accessToken = "";
let filtroId = "";

async function provisionManager(request: APIRequestContext) {
  const headers = { "X-Bootstrap-Token": bootstrapToken! };
  const listed = await request.get(`${baseURL}/api/v0/auth/users`, { headers });
  expect(listed.ok(), listed.ok() ? "" : await listed.text()).toBeTruthy();
  const users = (await listed.json()) as Array<{ id: string; email: string; role: string }>;
  const existing = users.find((user) => user.email === email);
  if (existing) {
    expect(existing.role, `${email} debe ser manager`).toBe("manager");
    const reset = await request.put(`${baseURL}/api/v0/auth/users/${existing.id}/password`, {
      headers,
      data: { password },
    });
    expect(reset.ok(), reset.ok() ? "" : await reset.text()).toBeTruthy();
    return;
  }
  const created = await request.post(`${baseURL}/api/v0/auth/users`, {
    headers,
    data: { email, password, name: "ARIA filtros E2E", role: "manager" },
  });
  expect(created.status(), await created.text()).toBe(201);
}

async function login(request: APIRequestContext) {
  const response = await request.post(`${baseURL}/api/v0/auth/login`, {
    data: { email, password },
  });
  expect(response.ok(), response.ok() ? "" : await response.text()).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

async function open(page: Page, path: string) {
  await page.addInitScript(
    (tokenValue) => localStorage.setItem("aria.auth.accessToken", tokenValue),
    accessToken,
  );
  await page.goto(path);
}

const auth = () => ({ Authorization: `Bearer ${accessToken}` });

test.beforeAll(async ({ request }) => {
  test.skip(
    !email || !password || !bootstrapToken,
    "El runner local debe proporcionar credenciales efímeras y el token bootstrap temporal.",
  );
  await provisionManager(request);
  accessToken = await login(request);
});

test("UI real: crea un filtro de canal desde Configuración → Filtros", async ({
  page,
  request,
}) => {
  const fields = await request.get(`${baseURL}/api/v0/filtros/fields`, { headers: auth() });
  expect(fields.ok(), await fields.text()).toBeTruthy();
  const channel = ((await fields.json()) as Array<{ field_id: string; field: string }>).find(
    (f) => f.field === "channel",
  );
  expect(channel, "el esquema activo debe tener el campo channel").toBeTruthy();

  await open(page, "/configuracion?tab=filtros");
  await expect(page.getByTestId("filtros-manager")).toBeVisible();
  await page.getByRole("button", { name: "Nuevo filtro", exact: true }).click();
  const drawer = page.getByTestId("side-drawer");
  await drawer.getByLabel("Nombre del filtro", { exact: true }).fill(filtroName);
  await drawer.getByLabel("Campo del esquema", { exact: true }).selectOption(channel!.field_id);
  await expect(drawer.getByTestId("filtro-field-sample")).toBeVisible();
  await drawer.getByRole("button", { name: "Siguiente", exact: true }).click();
  await drawer.getByRole("button", { name: "Categoría", exact: true }).click();
  // Deselect what the preview proposed and keep only the E2E code.
  // Unpressing shrinks the match, so take the first one until none is left.
  const proposed = drawer
    .locator('[aria-label="Tipo y buckets"] button[aria-pressed="true"]')
    .filter({ hasNotText: /^Categoría$/ });
  while (await proposed.count()) await proposed.first().click();
  await drawer.getByLabel("Nueva categoría", { exact: true }).fill(channelCode);
  await drawer.getByRole("button", { name: "Agregar", exact: true }).click();
  await drawer.getByRole("button", { name: "Siguiente", exact: true }).click();
  await drawer.getByLabel(`Etiqueta de ${channelCode}`, { exact: true }).fill(channelLabel);
  await drawer.getByRole("button", { name: "Siguiente", exact: true }).click();
  await drawer.getByLabel("Dashboard", { exact: true }).check();
  await drawer.getByLabel("Histórico de fraude", { exact: true }).check();
  await drawer.getByLabel("En proceso", { exact: true }).check();
  await drawer.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(drawer.getByText(/cuenta las alertas desde que se activa/)).toBeVisible();
  await drawer.getByRole("button", { name: "Crear filtro", exact: true }).click();
  await expect(page.getByRole("cell", { name: filtroName, exact: true })).toBeVisible();

  const listed = await request.get(`${baseURL}/api/v0/filtros`, { headers: auth() });
  const created = (
    (await listed.json()) as Array<{ id: string; name: string; status: string }>
  ).find((f) => f.name === filtroName);
  expect(created?.status).toBe("active");
  filtroId = created!.id;
});

test("API/UI real: una alerta nueva aparece en Dashboard e Histórico con la etiqueta", async ({
  page,
  request,
}) => {
  test.skip(!filtroId, "Requiere el filtro del paso anterior.");
  const eventId = `E2E-FILTROS-${stamp}`;
  const created = await request.post(`${baseURL}/api/v0/alerts/test`, {
    headers: auth(),
    data: {
      event: {
        eventId,
        eventid: eventId,
        eventType: "E2E filtros",
        eventtype: "E2E filtros",
        customerId: `E2E-FILTROS-CUSTOMER-${stamp}`,
        customerid: `E2E-FILTROS-CUSTOMER-${stamp}`,
        fecha_transaccion: new Date().toISOString(),
        channel: channelCode,
        integrationpoint: "E2E",
        amount_value: 1000,
      },
    },
  });
  expect(created.ok(), created.ok() ? "" : await created.text()).toBeTruthy();
  const { alert_id: alertId } = (await created.json()) as { alert_id: string };

  // Server-side cut: the history endpoint returns the alert with its bucket.
  await expect
    .poll(
      async () => {
        const history = await request.get(
          `${baseURL}/api/v0/alerts/history?limit=50&filtro=${encodeURIComponent(`${filtroId}:${channelCode}`)}`,
          { headers: auth() },
        );
        const body = (await history.json()) as {
          items: Array<{ alert_id: string; filter_values?: Record<string, string> }>;
        };
        return body.items.find((i) => i.alert_id === alertId)?.filter_values?.[filtroId] ?? null;
      },
      { timeout: 90_000 },
    )
    .toBe(channelCode);

  await open(page, `/historico-fraude?filtro=${encodeURIComponent(`${filtroId}:${channelCode}`)}`);
  await expect(page.getByTestId(`filtro-${filtroId}`)).toContainText(channelLabel);
  await expect(page.getByRole("columnheader", { name: filtroName })).toBeVisible();
  await expect(page.getByRole("cell", { name: channelLabel }).first()).toBeVisible();

  // En proceso: the bar and the column come from the same filtro, and the queue
  // endpoints carry the bucket of each live alert.
  await open(page, "/cola");
  await expect(page.getByTestId(`filtro-${filtroId}`)).toContainText(filtroName);
  await expect(page.getByRole("columnheader", { name: filtroName })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Canal" })).toHaveCount(0);
  for (const path of ["analyst-queue", "analyst-queue/in-process"]) {
    const queue = await request.get(`${baseURL}/api/v0/${path}`, { headers: auth() });
    expect(queue.ok(), await queue.text()).toBeTruthy();
    // Bucket values are frozen when an alert arrives, so alerts that were already
    // live before this filtro existed legitimately carry none: check only ours.
    const items = (await queue.json()) as Array<{
      alert_id: string;
      filter_values: Record<string, string>;
    }>;
    const ours = items.find((item) => item.alert_id === alertId);
    if (ours) expect(ours.filter_values[filtroId]).toBe(channelCode);
  }

  await open(page, "/dashboard");
  const card = page.getByTestId(`filtro-distribution-${filtroId}`);
  await expect(card).toContainText(filtroName);
  await expect(card).toContainText(channelLabel, { timeout: 60_000 });
  await page.getByTestId(`filtro-${filtroId}`).click();
  await page.getByRole("option", { name: channelLabel }).click();
  await expect(page).toHaveURL(new RegExp(`filtro=${encodeURIComponent(filtroId)}`));
});

test("API real: el esquema no puede re-mapear un campo usado por un filtro activo", async ({
  request,
}) => {
  test.skip(!filtroId, "Requiere el filtro del paso anterior.");
  const active = await request.get(`${baseURL}/api/v0/alert-schema/active`, { headers: auth() });
  const schema = (await active.json()) as {
    version: number;
    fields: Array<Record<string, unknown> & { field: string; field_ds_loc: string }>;
    field_roles: Record<string, string>;
  };
  const fields = schema.fields.map((f) =>
    f.field === "channel" ? { ...f, field_ds_loc: `${f.field_ds_loc}_e2e_movido` } : f,
  );
  const draft = await request.post(`${baseURL}/api/v0/alert-schema/drafts`, {
    headers: auth(),
    data: { fields, field_roles: schema.field_roles, based_on_version: schema.version },
  });
  expect(draft.status(), await draft.text()).toBe(409);
  const detail = ((await draft.json()) as { detail: string }).detail;
  expect(detail).toContain(filtroName);
  expect(detail).toContain("Configuración → Filtros");

  const usage = await request.get(`${baseURL}/api/v0/alert-schema/usage`, { headers: auth() });
  const consumers = (
    (await usage.json()) as {
      fields: Record<string, Array<{ kind: string; ref: string }>>;
    }
  ).fields;
  expect(
    Object.values(consumers)
      .flat()
      .some((c) => c.kind === "filtro" && c.ref === filtroId),
  ).toBe(true);
});

test.afterAll(async ({ request }) => {
  if (!filtroId || !accessToken) return;
  await request.post(`${baseURL}/api/v0/filtros/${filtroId}/deactivate`, { headers: auth() });
});
