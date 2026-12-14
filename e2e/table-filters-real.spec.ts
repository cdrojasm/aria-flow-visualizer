import { expect, test, type APIRequestContext } from "@playwright/test";

// Real stack through nginx: the manager chooses which filters a table shows
// (Configuración → Operación), the dashboard follows, the voicebot stage is
// gone from the live funnel and a chat conversation can be deleted.
test.setTimeout(180_000);

const email = process.env.E2E_MANAGER_EMAIL ?? "";
const password = process.env.E2E_MANAGER_PASSWORD ?? "";
let token = "";
let originalFilters: Record<string, string[]> = {};
let api: APIRequestContext;

async function settings() {
  const response = await api.get("/api/v0/operational-settings");
  expect(response.ok()).toBeTruthy();
  return response.json();
}

test.beforeAll(async ({ playwright }) => {
  test.skip(!email || !password, "Faltan E2E_MANAGER_EMAIL / E2E_MANAGER_PASSWORD");
  api = await playwright.request.newContext({ baseURL: "http://localhost" });
  const login = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(login.ok(), await login.text()).toBeTruthy();
  token = (await login.json()).access_token;
  api = await playwright.request.newContext({
    baseURL: "http://localhost",
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  originalFilters = (await settings()).table_filters ?? {};
});

test.afterAll(async () => {
  if (!api) return;
  const current = await settings();
  await api.put("/api/v0/operational-settings", {
    data: { settings: { ...current, table_filters: originalFilters } },
  });
});

test("el manager elige los filtros de la distribución y el dashboard los sigue", async ({
  page,
}) => {
  await page.addInitScript((accessToken) => {
    localStorage.setItem("aria.auth.accessToken", accessToken);
  }, token);

  // Default: segment, método de resolución and configuración only.
  const current = await settings();
  await api.put("/api/v0/operational-settings", {
    data: { settings: { ...current, table_filters: {} } },
  });
  await page.goto("/dashboard");
  await page.getByRole("tab", { name: "Por dimensión" }).click();
  for (const name of ["Segmento", "Método de resolución", "Configuración"]) {
    await expect(page.getByRole("tab", { name, exact: true })).toBeVisible();
  }
  for (const name of ["Canal", "Subcanal", "Origen"]) {
    await expect(page.getByRole("tab", { name, exact: true })).toHaveCount(0);
  }
  // The voicebot stage is not offered any more.
  await page.getByRole("tab", { name: "Tiempo real" }).click();
  await expect(page.getByText("Referidas a analista")).toBeVisible();
  await expect(page.getByText("En llamada con Voicebot")).toHaveCount(0);

  // Manager turns "Canal" on from the configuration screen.
  await page.goto("/configuracion");
  await page.getByRole("button", { name: "Operación (inmediata)" }).click();
  await page.getByLabel("Dashboard · distribución por dimensión: Canal").check();
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v0/operational-settings") &&
      response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: /Guardar y aplicar/ }).click();
  expect((await saved).ok()).toBeTruthy();

  await page.goto("/dashboard");
  await page.getByRole("tab", { name: "Por dimensión" }).click();
  await expect(page.getByRole("tab", { name: "Canal", exact: true })).toBeVisible();

  // "Evaluación de razonamiento" lives under Asistente y optimizador, not Operación.
  await page.goto("/configuracion");
  await page.getByRole("button", { name: "Operación (inmediata)" }).click();
  await expect(page.getByText("Evaluación de razonamiento")).toHaveCount(0);
  await page.getByRole("button", { name: "Asistente y optimizador" }).click();
  await expect(page.getByText("Evaluación de razonamiento")).toBeVisible();
});

test("una tabla sin filtros no muestra su barra y el chat borra conversaciones", async ({
  page,
}) => {
  await page.addInitScript((accessToken) => {
    localStorage.setItem("aria.auth.accessToken", accessToken);
  }, token);
  const current = await settings();
  await api.put("/api/v0/operational-settings", {
    data: { settings: { ...current, table_filters: { queue: [] } } },
  });
  await page.goto("/cola");
  await expect(page.getByRole("combobox", { name: "Segmento" })).toHaveCount(0);

  await page.goto("/biblioteca");
  await page.getByRole("button", { name: "Abrir asistente ARIA" }).click();
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith("/api/v0/agent/sessions") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Nueva", exact: true }).click();
  const session = (await (await created).json()) as { session_id: string };
  const deleted = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/v0/agent/sessions/${session.session_id}`) &&
      response.request().method() === "DELETE",
  );
  await page.getByRole("button", { name: "Borrar conversación" }).click();
  await page.getByRole("button", { name: "Eliminar" }).click();
  expect((await deleted).status()).toBe(204);
  const list = await api.get("/api/v0/agent/sessions?limit=50");
  const ids = ((await list.json()) as { session_id: string }[]).map((item) => item.session_id);
  expect(ids).not.toContain(session.session_id);
});
