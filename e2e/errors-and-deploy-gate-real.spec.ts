import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// PENDIENTES 17.10 / 17.11 + error codes. Real API through nginx, nothing
// mocked: the deploy gate requires a finished test of the exact version, and
// API failures reach the user as Spanish messages (code + catalog), never as
// raw JSON or English provider text.
test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const suffix = randomUUID().slice(0, 8);
const managerEmail = process.env.E2E_MANAGER_EMAIL;
const managerPassword = process.env.E2E_MANAGER_PASSWORD;
const channelManagerEmail = process.env.E2E_CHANNEL_MANAGER_EMAIL;
const channelManagerPassword = process.env.E2E_CHANNEL_MANAGER_PASSWORD;

type Configuration = {
  configuration_id: string;
  version: number;
  name: string;
  general: unknown;
  infra: unknown;
  test: unknown;
  segments: unknown;
};
type ErrorBody = { detail: unknown; code: string; params?: Record<string, unknown> };
type TestRun = {
  status: string;
  total: number;
  config: { configuration_ref: { configuration_id: string; version: number } | null };
};

async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function authenticatePage(page: Page, token: string) {
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: "aria.auth.accessToken",
    value: token,
  });
}

test.describe("errores con código y candado de despliegue por versión", () => {
  test.skip(
    !managerEmail || !managerPassword || !channelManagerEmail || !channelManagerPassword,
    "Define E2E_MANAGER_EMAIL/PASSWORD y E2E_CHANNEL_MANAGER_EMAIL/PASSWORD (usuarios de prueba locales).",
  );

  let manager: string;
  let channelManager: string;
  let untested: Configuration;

  test.beforeAll(async ({ request }) => {
    manager = await login(request, managerEmail!, managerPassword!);
    channelManager = await login(request, channelManagerEmail!, channelManagerPassword!);
    const active = await request.get("/api/v0/configurations/active", { headers: auth(manager) });
    expect(active.ok(), `configuración activa: ${await active.text()}`).toBeTruthy();
    const base = (await active.json()) as Configuration;
    // A brand-new lineage: its v1 has never been tested.
    const created = await request.post("/api/v0/configurations", {
      headers: auth(manager),
      data: {
        name: `E2E candado ${suffix}`,
        description: "17.10: sin test de esta versión no se despliega",
        general: base.general,
        infra: base.infra,
        test: base.test,
        segments: base.segments,
      },
    });
    expect(created.ok(), `crear versión: ${await created.text()}`).toBeTruthy();
    untested = (await created.json()) as Configuration;
  });

  test("la API rechaza activar o pedir despliegue sin un test terminado de esa versión", async ({
    request,
  }) => {
    // Precondition that makes the old global lock pass: some other version
    // may well have finished tests; none of them must count for this one.
    const runsResponse = await request.get("/api/v0/test-runs?order=desc", {
      headers: auth(manager),
    });
    expect(runsResponse.ok()).toBeTruthy();
    const runs = (await runsResponse.json()) as TestRun[];
    expect(
      runs.some(
        (run) =>
          run.config.configuration_ref?.configuration_id === untested.configuration_id &&
          run.config.configuration_ref.version === untested.version,
      ),
    ).toBe(false);

    const activation = await request.post(
      `/api/v0/configurations/${encodeURIComponent(untested.configuration_id)}/versions/${untested.version}/activate`,
      { headers: auth(manager) },
    );
    expect(activation.status()).toBe(409);
    const activationBody = (await activation.json()) as ErrorBody;
    expect(activationBody.code).toBe("configuration.not_tested");
    expect(activationBody.params).toEqual({
      configuration_id: untested.configuration_id,
      version: untested.version,
    });
    expect(String(activationBody.detail)).toMatch(/no tiene un test terminado/);

    const preview = await request.get(
      `/api/v0/configuration-deploy-requests/preview?target_configuration_id=${encodeURIComponent(untested.configuration_id)}&target_version=${untested.version}`,
      { headers: auth(channelManager) },
    );
    expect(preview.status()).toBe(422);
    expect(((await preview.json()) as ErrorBody).code).toBe("configuration.not_tested");
  });

  test("la UI bloquea Desplegar y explica que falta un test de esa versión", async ({ page }) => {
    await authenticatePage(page, manager);
    await page.goto("/configuracion");
    await expect(page.getByRole("heading", { name: "Configuración del Agente" })).toBeVisible();

    const configSection = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Configuraciones" }) });
    const configPicker = configSection
      .getByRole("button", { name: "Configuración", exact: true })
      .locator("..");
    await configPicker.getByRole("button", { name: "Configuración", exact: true }).click();
    await configPicker.getByRole("button").filter({ hasText: untested.name }).last().click();

    // El historial de versiones arranca contraído; "Desplegar" vive en cada fila.
    // Nombre exacto: el panel de solicitudes tiene botones "Aprobar y desplegar".
    await configSection.getByRole("button", { name: /^Versión/ }).click();
    await configSection.getByRole("button", { name: "Desplegar", exact: true }).first().click();
    const warning = page.getByTestId("deploy-gate-warning");
    await expect(warning).toContainText(
      `La versión v${untested.version} no tiene un test terminado`,
    );
    await expect(warning).toContainText("los tests de otras versiones no cuentan");

    await page.getByPlaceholder("CONFIRMAR").fill("CONFIRMAR");
    const confirm = page.getByRole("button", { name: /Desplegar ahora|Programar despliegue/ });
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveAttribute(
      "title",
      "Corre un test de esta versión en Testing y espera a que termine antes de desplegarla",
    );
  });

  test("un error de validación de la API se muestra como aviso en español", async ({ page }) => {
    await authenticatePage(page, manager);
    await page.goto("/biblioteca");
    await page.getByRole("button", { name: "Segmentos", exact: true }).click();
    await page.getByRole("button", { name: "Nuevo segmento" }).click();
    // The form has no length limit; the API allows 200 characters.
    await page.getByPlaceholder("Tarjetas").fill(`E2E canal ${suffix} `.padEnd(201, "x"));

    const response = page.waitForResponse(
      (candidate) =>
        candidate.url().includes("/api/v0/library/channels") &&
        candidate.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Crear", exact: true }).click();
    const failed = await response;
    expect(failed.status()).toBe(422);
    expect(((await failed.json()) as ErrorBody).code).toBe("request_validation");

    const toast = page.locator("[data-sonner-toast]").first();
    await expect(toast).toContainText(
      "Revisa los datos enviados: «name» debe tener como máximo 200 caracteres.",
    );
    await expect(toast).not.toContainText("String should have");
    await expect(toast).not.toContainText("{");
  });

  // 17.11 needs an embedding deployment that does not exist. Run it against
  // a stack started with a wrong EMBEDDING_MODEL (E2E_BROKEN_EMBEDDING=1).
  test("un embedding inexistente responde 502 con mensaje claro y sin traza", async ({
    page,
    request,
  }) => {
    test.skip(
      process.env.E2E_BROKEN_EMBEDDING !== "1",
      "Requiere un stack con EMBEDDING_MODEL apuntando a un despliegue inexistente.",
    );
    const created = await request.post("/api/v0/library/taxonomies", {
      headers: auth(manager),
      data: {
        code: `E2E-EMB-${suffix}`,
        name: `Taxonomía sin embedding ${suffix}`,
        description: "17.11",
        variables: [],
        examples: [],
      },
    });
    expect(created.status()).toBe(502);
    const body = (await created.json()) as ErrorBody;
    expect(body.code).toBe("ai_provider.model_not_found");
    expect(body.params).toEqual({ kind: "embedding" });
    expect(String(body.detail)).toMatch(
      /^El modelo de embeddings configurado no existe o no está disponible/,
    );
    expect(JSON.stringify(body)).not.toMatch(/Traceback|DeploymentNotFound/);

    await authenticatePage(page, manager);
    await page.goto("/biblioteca");
    await expect(page.getByRole("heading", { name: "Biblioteca" })).toBeVisible();
  });
});
