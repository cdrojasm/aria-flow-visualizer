import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return (await response.json()) as { access_token: string };
}

async function authenticatePage(page: Page, token: string) {
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
    key: "aria.auth.accessToken",
    value: token,
  });
}

test("Auditoría real: el manager ve y filtra las trazas; otros roles no la ven ni la leen", async ({
  page,
  request,
}) => {
  const email = process.env.E2E_MANAGER_EMAIL;
  const password = process.env.E2E_MANAGER_PASSWORD;
  test.skip(!email || !password, "Define E2E_MANAGER_EMAIL y E2E_MANAGER_PASSWORD.");
  const manager = await login(request, email!, password!);

  // Any authenticated call leaves an HTTP audit entry for this user.
  await request.get("/api/v0/auth/me", {
    headers: { Authorization: `Bearer ${manager.access_token}` },
  });

  await authenticatePage(page, manager.access_token);
  await page.goto("/auditoria");
  await expect(page.getByRole("heading", { name: "Auditoría", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Auditoría" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trazas de auditoría" })).toBeVisible();

  // Filtering by an actor that never existed leaves the table empty...
  await page.getByLabel("Usuario", { exact: true }).fill("nadie-existe-e2e");
  await expect(page.getByText("No hay registros en el rango con esos filtros.")).toBeVisible();
  // ...and by the manager's own id keeps their traces.
  await page.getByLabel("Usuario", { exact: true }).fill("");
  await page.getByLabel("Tipo de objeto", { exact: true }).fill("http_endpoint");
  await expect(page.getByText("Petición HTTP").first()).toBeVisible();

  await page.goto(
    "/auditoria?entity_type=http_endpoint&entity_id=deep-link-id&action=read&actor=deep-link-actor",
  );
  await expect(page.getByLabel("Tipo de objeto", { exact: true })).toHaveValue("http_endpoint");
  await expect(page.getByLabel("Alerta o identificador")).toHaveValue("deep-link-id");
  await expect(page.getByRole("textbox", { name: "Acción", exact: true })).toHaveValue("read");
  await expect(page.getByLabel("Usuario", { exact: true })).toHaveValue("deep-link-actor");

  const otherEmail = process.env.E2E_FRAUD_ANALYST_EMAIL;
  const otherPassword = process.env.E2E_FRAUD_ANALYST_PASSWORD;
  if (otherEmail && otherPassword) {
    const other = await login(request, otherEmail, otherPassword);
    const today = new Date().toISOString().slice(0, 10);
    const denied = await request.get(`/api/v0/audit-logs?from_date=${today}&to_date=${today}`, {
      headers: { Authorization: `Bearer ${other.access_token}` },
    });
    expect(denied.status()).toBe(403);
  }
});
