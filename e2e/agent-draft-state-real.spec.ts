import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { captureTurn } from "./agent-chat-helpers";

// Real E2E (nginx + API + LLM): a conversation keeps the draft it produced. A
// follow-up is answered about that draft, can revise it, and survives a reload.
// Nothing is applied to the library.
test.setTimeout(600_000);

let api: APIRequestContext;
let token = "";

// Page responses and API responses share these three methods.
async function checked(
  response: { ok(): boolean; status(): number; text(): Promise<string> },
  label: string,
) {
  expect(response.ok(), `${label}: ${response.status()} ${await response.text()}`).toBeTruthy();
  return JSON.parse(await response.text());
}

function bootstrapToken() {
  if (process.env.E2E_BOOTSTRAP_TOKEN) return process.env.E2E_BOOTSTRAP_TOKEN;
  const project = process.env.LOCAL_DOCKER_PROJECT ?? "aria-local";
  const containerId = execFileSync(
    "docker",
    ["compose", "-p", project, "-f", "deploy/local/docker/docker-compose.yml", "ps", "-q", "api"],
    { cwd: resolve(process.cwd(), "../backend"), encoding: "utf8" },
  ).trim();
  const env: string[] = JSON.parse(
    execFileSync("docker", ["inspect", containerId], { encoding: "utf8" }),
  )[0].Config.Env;
  return env
    .find((value) => value.startsWith("AUTH_BOOTSTRAP_TOKEN="))!
    .split("=")
    .slice(1)
    .join("=");
}

const send = (page: Page, text: string) =>
  captureTurn(
    page,
    async () => {
      await page.getByLabel("Mensaje para ARIA").fill(text);
      await page.getByRole("button", { name: "Enviar" }).click();
    },
    240_000,
  );

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost",
  });
  const email = `e2e-agent-drafts-${randomUUID()}@aria.test`;
  const password = `Aria-${randomUUID()}-Aa9!`;
  await checked(
    await api.post("/api/v0/auth/users", {
      headers: { "X-Bootstrap-Token": bootstrapToken() },
      data: { email, password, name: "E2E borradores", role: "channel_manager" },
    }),
    "crear usuario",
  );
  token = (
    await checked(await api.post("/api/v0/auth/login", { data: { email, password } }), "login")
  ).access_token;
});

test("la conversación recuerda el borrador abierto, también tras recargar", async ({ page }) => {
  await page.addInitScript((value) => localStorage.setItem("aria.auth.accessToken", value), token);
  await page.goto("/configuracion");
  await page.getByRole("button", { name: "Abrir asistente ARIA" }).click();
  await page.getByRole("button", { name: "Nueva", exact: true }).click();

  const generated = page.waitForResponse(
    (r) => r.url().endsWith("/modus-operandi-drafts") && r.request().method() === "POST",
    { timeout: 300_000 },
  );
  await send(
    page,
    `Crea un modus operandi E2E ${randomUUID().slice(0, 8)}: suplantación del titular en canal digital.`,
  );
  await checked(await generated, "generar borrador");
  await page.keyboard.press("Escape");

  const { reply } = await send(
    page,
    "ayúdame a editar el estado actual, me falta configurar el fallback",
  );
  expect(reply.content.toLowerCase()).toMatch(/voicebot|analista/);
  expect(reply.content).not.toMatch(/avatar|component:/i);
  // Only the open draft is offered: no row with every "Crear borrador de ...".
  await expect(page.getByRole("button", { name: /Crear borrador de/ })).toHaveCount(0);

  const revised = page.waitForResponse(
    (r) => r.url().endsWith("/modus-operandi-drafts") && r.request().method() === "POST",
    { timeout: 300_000 },
  );
  await page.getByRole("button", { name: "Actualizar borrador desde este mensaje" }).click();
  const response = await revised;
  expect(response.request().postDataJSON().base_package_id).toBeTruthy();
  const next = await checked(response, "actualizar borrador");

  await page.reload();
  await page.getByRole("button", { name: "Abrir asistente ARIA" }).click();
  await page
    .getByRole("button", { name: /^(Ver detalle|Abrir propuesta)/ })
    .last()
    .click();
  await expect(page.getByTestId("side-drawer")).toContainText(next.package_id.slice(0, 8));
});
