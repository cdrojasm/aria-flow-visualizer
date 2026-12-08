import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * 16.12 / 16.13 por nginx con datos reales:
 * - una versión guardada con el nombre antiguo `aric_action` sigue cargando,
 *   la API responde solo `aria_action` y la UI lo rotula "ARIAAction";
 * - cada operador de las decisiones determinísticas tiene su ayuda y
 *   "está en categoría" se escribe como lista separada por comas.
 */
const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const channelManagerEmail = process.env.E2E_CHANNEL_MANAGER_EMAIL;
const channelManagerPassword = process.env.E2E_CHANNEL_MANAGER_PASSWORD;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post(`${baseURL}/api/v0/auth/login`, { data: { email, password } });
  expect(response.ok(), `login: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

async function authenticatePage(page: Page, token: string) {
  await page.addInitScript(
    (value) => window.localStorage.setItem("aria.auth.accessToken", value),
    token,
  );
}

async function openConfiguration(page: Page, name: string) {
  await page.goto("/configuracion");
  await expect(page.getByRole("heading", { name: "Configuración del Agente" })).toBeVisible();
  const configSection = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Configuraciones" }) });
  const configPicker = configSection
    .getByRole("button", { name: "Configuración", exact: true })
    .locator("..");
  await configPicker.getByRole("button", { name: "Configuración", exact: true }).click();
  const row = configPicker.getByRole("button").filter({ hasText: name }).last();
  await expect(row).toBeVisible();
  await row.click();
}

test("ARIAAction: compatibilidad con aric_action y ayuda de operadores", async ({
  page,
  request,
}) => {
  test.skip(
    !channelManagerEmail || !channelManagerPassword,
    "Define E2E_CHANNEL_MANAGER_EMAIL y E2E_CHANNEL_MANAGER_PASSWORD.",
  );
  const token = await login(request, channelManagerEmail!, channelManagerPassword!);
  const headers = { Authorization: `Bearer ${token}` };
  const active = (await (
    await request.get(`${baseURL}/api/v0/configurations/active`, { headers })
  ).json()) as Json;

  // Una versión aislada cuya única regla llega con el nombre anterior al cambio.
  const segments = structuredClone(active.segments) as Record<string, Json>;
  // Every segment gets the rule, so the first one in the picker has it too.
  const legacyRule = {
    id: `r-${randomUUID().slice(0, 8)}`,
    variable: "tipo_evento",
    comparison: "in",
    values: ["COMPRA", "RETIRO"],
    score: 0,
    decision: "risk",
    aric_action: "hard_block",
  };
  for (const segment of Object.values(segments)) {
    segment.agent.deterministic.rules = [legacyRule];
  }
  const [code] = Object.keys(segments);
  const configName = `E2E ariaAction ${randomUUID()}`;
  const created = await request.post(`${baseURL}/api/v0/configurations`, {
    headers,
    data: {
      name: configName,
      description: "Regla determinística con el nombre heredado aric_action.",
      general: active.general,
      infra: active.infra,
      test: active.test,
      segments,
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const saved = (await created.json()) as Json;
  const savedRule = saved.segments[code].agent.deterministic.rules[0];
  expect(savedRule.aria_action).toBe("hard_block");
  expect(savedRule).not.toHaveProperty("aric_action");

  await authenticatePage(page, token);
  await openConfiguration(page, configName);
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  await page.getByTestId("agent-segment-picker").getByRole("button").first().click();
  await page.getByRole("button", { name: "Determinístico", exact: true }).click();

  // 16.12: rótulo ARIAAction con el valor guardado; ningún texto "ARIC:".
  const action = page.getByTestId("deterministic-aria-action").first();
  await expect(action).toContainText("ARIAAction");
  await expect(action.getByRole("combobox")).toHaveValue("hard_block");
  await expect(page.getByText(/ARIC: bloqueo/)).toHaveCount(0);

  // 16.13: "está en categoría" se edita como lista separada por comas...
  await expect(page.getByRole("textbox", { name: "Valores separados por comas" })).toHaveValue(
    "COMPRA, RETIRO",
  );
  // ...y su ayuda explica el formato.
  await page.getByRole("button", { name: "Ayuda del operador: está en categoría" }).click();
  await expect(page.getByTestId("rule-operator-help-content")).toContainText("separados por comas");
  await page.keyboard.press("Escape");

  // La guía lista todos los operadores.
  const guide = page.getByTestId("rule-operator-guide");
  await guide.getByText(/Cómo funcionan los operadores/).click();
  for (const operator of ["gt", "gte", "lt", "lte", "eq", "neq", "between", "in"]) {
    await expect(guide.getByTestId(`rule-operator-guide-${operator}`)).toBeVisible();
  }
});
