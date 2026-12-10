import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// 17.12: a deploy request can be rejected (approvers, reason required) or
// withdrawn (requester or manager), and unused configurations can be
// archived and restored. Real API data through the nginx /api proxy; no mocks.

test.setTimeout(180_000);

type Auth = { access_token: string };
type DeployRequest = {
  id: string;
  title: string;
  status: string;
  close_reason: string | null;
  closed_by: string | null;
};
type Configuration = {
  configuration_id: string;
  version: number;
  name: string;
  archived?: boolean;
};

const env = {
  managerEmail: process.env.E2E_MANAGER_EMAIL,
  managerPassword: process.env.E2E_MANAGER_PASSWORD,
  channelEmail: process.env.E2E_CHANNEL_MANAGER_EMAIL,
  channelPassword: process.env.E2E_CHANNEL_MANAGER_PASSWORD,
  configurationId: process.env.E2E_DEPLOY_CONFIGURATION_ID,
  version: Number(process.env.E2E_DEPLOY_VERSION),
};
const missingEnv =
  !env.managerEmail ||
  !env.managerPassword ||
  !env.channelEmail ||
  !env.channelPassword ||
  !env.configurationId ||
  !Number.isInteger(env.version) ||
  env.version < 1;
const SKIP_REASON =
  "Define credenciales de manager y channel_manager, E2E_DEPLOY_CONFIGURATION_ID y E2E_DEPLOY_VERSION (versión probada e inactiva) para un entorno E2E aislado.";

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as Auth).access_token;
}

async function authenticatePage(page: Page, token: string) {
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: "aria.auth.accessToken",
    value: token,
  });
}

async function createDeployRequest(api: APIRequestContext, token: string, title: string) {
  const response = await api.post("/api/v0/configuration-deploy-requests", {
    headers: auth(token),
    data: {
      target_configuration_id: env.configurationId,
      target_version: env.version,
      title,
      message: `Solicitud E2E ${title}`,
    },
  });
  expect(response.ok(), `crear solicitud: ${await response.text()}`).toBeTruthy();
  return (await response.json()) as DeployRequest;
}

async function deployRequest(api: APIRequestContext, token: string, id: string) {
  const response = await api.get("/api/v0/configuration-deploy-requests", {
    headers: auth(token),
  });
  expect(response.ok(), `solicitudes: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as DeployRequest[]).find((item) => item.id === id);
}

async function withdrawIfPending(api: APIRequestContext, token: string, id: string) {
  const current = await deployRequest(api, token, id);
  if (current?.status === "pending") {
    await api.post(`/api/v0/configuration-deploy-requests/${id}/withdraw`, {
      headers: auth(token),
      data: { reason: "Limpieza E2E" },
    });
  }
}

test.describe("E01b real: rechazar y retirar solicitudes de despliegue", () => {
  test.skip(missingEnv, SKIP_REASON);

  test("un approver rechaza con motivo y la solicitud ya no se puede aprobar", async ({
    page,
    request,
  }) => {
    const manager = await login(request, env.managerEmail!, env.managerPassword!);
    const channel = await login(request, env.channelEmail!, env.channelPassword!);
    const title = `E01b rechazo ${Date.now()}`;
    const created = await createDeployRequest(request, channel, title);
    const reason = "Versión de prueba, no va a producción";

    try {
      await authenticatePage(page, manager);
      await page.goto("/configuracion");
      const panel = page.getByTestId("deploy-requests-panel");
      await expect(panel.getByRole("heading", { name: "Solicitudes de despliegue" })).toBeVisible();
      await panel.getByLabel("Filtrar por estado").selectOption("pending");
      const row = panel.getByTestId("deploy-request-row").filter({ hasText: title });
      await expect(row).toBeVisible();

      await row.getByRole("button", { name: "Ver detalle" }).click();
      const detail = page.getByTestId("side-drawer");
      await expect(detail.getByText("Detalle del despliegue")).toBeVisible();
      await expect(detail).toContainText(`${env.configurationId}:v${env.version}`);
      await expect(detail).toContainText("Configuración activa al solicitar");
      await expect(detail).toContainText("Segmentos afectados");
      await expect(detail).toContainText("E2E Channel Manager");
      await expect(detail).toContainText(`Solicitud E2E ${title}`);
      await expect(detail).toContainText("Diferencias contra la configuración activa");
      const testResults = detail.getByTestId("deploy-request-tests");
      await expect(testResults).toContainText("Pruebas de la versión solicitada");
      await expect(testResults).toContainText("Fallidos/total:");
      await expect(testResults.getByRole("link", { name: "Ver prueba en Testing" })).toHaveAttribute(
        "href",
        /^\/testing\//,
      );
      await expect(
        detail
          .getByRole("columnheader", { name: "Activo" })
          .or(detail.getByText("No hay diferencias registradas.")),
      ).toBeVisible();
      await detail.getByRole("button", { name: "Cerrar panel" }).click();

      await row.getByRole("button", { name: "Rechazar" }).click();
      const dialog = page.getByRole("dialog", { name: "Rechazar solicitud" });
      await expect(dialog.getByRole("button", { name: "Confirmar rechazo" })).toBeDisabled();
      await dialog.getByLabel("Motivo").fill(reason);
      const rejectResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/configuration-deploy-requests/${created.id}/reject`),
      );
      await dialog.getByRole("button", { name: "Confirmar rechazo" }).click();
      expect((await rejectResponse).ok()).toBeTruthy();
      await expect(dialog).toHaveCount(0);

      await panel.getByLabel("Filtrar por estado").selectOption("rejected");
      const rejectedRow = panel.getByTestId("deploy-request-row").filter({ hasText: title });
      await expect(rejectedRow).toHaveAttribute("data-status", "rejected");
      await expect(rejectedRow.getByText("Rechazada")).toBeVisible();
      await expect(rejectedRow.getByText(`«${reason}»`)).toBeVisible();
      await expect(rejectedRow.getByRole("button", { name: /Aprobar y desplegar/ })).toHaveCount(0);

      const stored = await deployRequest(request, manager, created.id);
      expect(stored?.status).toBe("rejected");
      expect(stored?.close_reason).toBe(reason);
      expect(stored?.closed_by).toBeTruthy();

      // Approving a rejected request is a Spanish 409, never a deployment.
      const approve = await request.post(
        `/api/v0/configuration-deploy-requests/${created.id}/approve`,
        { headers: auth(manager) },
      );
      expect(approve.status()).toBe(409);
      expect(((await approve.json()) as { detail: string }).detail).toMatch(
        /^La solicitud ya fue rechazada/,
      );
    } finally {
      await withdrawIfPending(request, manager, created.id);
    }
  });

  test("quien la pidió la retira y el channel manager solo ve las suyas", async ({
    page,
    request,
  }) => {
    const manager = await login(request, env.managerEmail!, env.managerPassword!);
    const channel = await login(request, env.channelEmail!, env.channelPassword!);
    const title = `E01b retiro ${Date.now()}`;
    const created = await createDeployRequest(request, channel, title);

    try {
      // A channel manager can't reject.
      const forbidden = await request.post(
        `/api/v0/configuration-deploy-requests/${created.id}/reject`,
        { headers: auth(channel), data: { reason: "No" } },
      );
      expect(forbidden.status()).toBe(403);

      await authenticatePage(page, channel);
      await page.goto("/configuracion");
      const panel = page.getByTestId("deploy-requests-panel");
      await expect(panel).toBeVisible();
      const row = panel.getByTestId("deploy-request-row").filter({ hasText: title });
      await expect(row).toBeVisible();
      await expect(row.getByRole("button", { name: /Aprobar y desplegar/ })).toHaveCount(0);
      await expect(row.getByRole("button", { name: "Rechazar" })).toHaveCount(0);

      await row.getByRole("button", { name: "Retirar" }).click();
      const dialog = page.getByRole("dialog", { name: "Retirar solicitud" });
      await dialog.getByRole("button", { name: "Confirmar retiro" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(row).toHaveAttribute("data-status", "withdrawn");
      await expect(row.getByText("Retirada")).toBeVisible();

      expect((await deployRequest(request, manager, created.id))?.status).toBe("withdrawn");
      const listed = await request.get("/api/v0/configuration-deploy-requests", {
        headers: auth(channel),
      });
      const own = (await listed.json()) as Array<DeployRequest & { requested_by_me: boolean }>;
      expect(own.every((item) => item.requested_by_me)).toBe(true);

      const again = await request.post(
        `/api/v0/configuration-deploy-requests/${created.id}/withdraw`,
        { headers: auth(channel) },
      );
      expect(again.status()).toBe(409);
    } finally {
      await withdrawIfPending(request, manager, created.id);
    }
  });
});

test.describe("E01c real: archivar y desarchivar configuraciones", () => {
  test.skip(missingEnv, SKIP_REASON);

  test("archiva una configuración sin uso, la oculta y la restaura", async ({ page, request }) => {
    const manager = await login(request, env.managerEmail!, env.managerPassword!);
    const channel = await login(request, env.channelEmail!, env.channelPassword!);
    const name = `E01c archivar ${Date.now()}`;
    const created = await request.post("/api/v0/configurations", {
      headers: auth(channel),
      data: { name, description: "Configuración E2E sin uso para archivar" },
    });
    expect(created.ok(), `crear configuración: ${await created.text()}`).toBeTruthy();
    const configuration = (await created.json()) as Configuration;

    // The active configuration is protected.
    const active = await request.get("/api/v0/configurations/active", { headers: auth(manager) });
    expect(active.ok()).toBeTruthy();
    const activeConfiguration = (await active.json()) as Configuration;
    const blocked = await request.post(
      `/api/v0/configurations/${encodeURIComponent(activeConfiguration.configuration_id)}/archive`,
      { headers: auth(manager) },
    );
    expect(blocked.status()).toBe(409);
    expect(((await blocked.json()) as { detail: string }).detail).toContain("activa en producción");

    await authenticatePage(page, manager);
    await page.goto("/configuracion");
    const configSection = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Configuraciones" }) });
    const configPicker = configSection
      .getByRole("button", { name: "Configuración", exact: true })
      .locator("..");
    await configPicker.getByRole("button", { name: "Configuración", exact: true }).click();
    await configPicker.getByRole("button").filter({ hasText: name }).last().click();

    await configSection.getByRole("button", { name: "Archivar configuración" }).click();
    await expect(configPicker.getByRole("button").filter({ hasText: name })).toHaveCount(0);
    const hidden = await request.get("/api/v0/configurations", { headers: auth(manager) });
    expect(
      ((await hidden.json()) as Configuration[]).some(
        (item) => item.configuration_id === configuration.configuration_id,
      ),
    ).toBe(false);

    await configSection.getByTestId("show-archived-configurations").check();
    const archivedRow = configPicker.getByRole("button").filter({ hasText: name }).last();
    await expect(archivedRow).toBeVisible();
    await expect(archivedRow.getByTestId("configuration-archived-badge")).toBeVisible();
    await archivedRow.click();
    await configSection.getByRole("button", { name: "Desarchivar configuración" }).click();
    await expect(archivedRow.getByTestId("configuration-archived-badge")).toHaveCount(0);

    await configSection.getByTestId("show-archived-configurations").uncheck();
    await expect(configPicker.getByRole("button").filter({ hasText: name }).last()).toBeVisible();

    // Leave the throwaway configuration archived (nothing is ever deleted).
    const cleanup = await request.post(
      `/api/v0/configurations/${encodeURIComponent(configuration.configuration_id)}/archive`,
      { headers: auth(manager) },
    );
    expect(cleanup.ok(), `archivar al terminar: ${await cleanup.text()}`).toBeTruthy();
  });
});
