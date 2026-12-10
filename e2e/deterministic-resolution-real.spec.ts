import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * 18.4 / 18.7.9 / 18.7.10 y 16.13 por nginx con datos reales:
 * - una versión guardada con `decision` + `aric_action` sigue cargando y la API
 *   responde solo `resolution_tag` / `resolution_method_id`;
 * - la regla tiene un único selector de resolución, alimentado por el catálogo;
 * - cada operador de las decisiones determinísticas tiene su ayuda.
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

test("camino de resolución único y ayuda de operadores", async ({ page, request }) => {
  test.skip(
    !channelManagerEmail || !channelManagerPassword,
    "Define E2E_CHANNEL_MANAGER_EMAIL y E2E_CHANNEL_MANAGER_PASSWORD.",
  );
  const token = await login(request, channelManagerEmail!, channelManagerPassword!);
  const headers = { Authorization: `Bearer ${token}` };
  const active = (await (
    await request.get(`${baseURL}/api/v0/configurations/active`, { headers })
  ).json()) as Json;

  // Un método del catálogo con descripción y campos JSON, elegible en la regla.
  const methodName = `E2E bloqueo ${randomUUID().slice(0, 8)}`;
  const method = await request.post(`${baseURL}/api/v0/resolution-method-catalog`, {
    headers,
    data: {
      value: methodName,
      resolution_tag: "block_hard",
      description: "Bloquea la operación y notifica.",
      parameters: [{ name: "motivo", type: "string", required: true }],
    },
  });
  expect(method.status(), await method.text()).toBe(201);
  const methodId = ((await method.json()) as { id: string }).id;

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
    segment.agent.deterministic.rules = [
      legacyRule,
      {
        ...legacyRule,
        id: `${legacyRule.id}-b`,
        aric_action: undefined,
        decision: undefined,
        resolution_tag: "block_hard",
        resolution_method_id: methodId,
      },
    ];
  }
  const [code] = Object.keys(segments);
  const configName = `E2E resolucion ${randomUUID()}`;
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
  expect(savedRule.resolution_tag).toBe("block_hard");
  for (const legacy of ["aric_action", "aria_action", "decision"]) {
    expect(savedRule).not.toHaveProperty(legacy);
  }

  await authenticatePage(page, token);
  await openConfiguration(page, configName);
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  await page.getByTestId("agent-segment-picker").getByRole("button").first().click();
  await page.getByRole("button", { name: "Determinístico", exact: true }).click();

  // A saved version is read only: one selector per rule, showing what it stored.
  const resolution = page.getByTestId("deterministic-resolution").nth(1);
  await expect(resolution.getByRole("combobox")).toHaveCount(1);
  await expect(resolution.getByRole("combobox")).toHaveValue(methodId);
  await expect(resolution).toContainText("Bloquea la operación y notifica.");
  await expect(resolution).toContainText("motivo*");

  // 16.13: "está en categoría" se edita como lista separada por comas...
  await expect(
    page.getByRole("textbox", { name: "Valores separados por comas" }).first(),
  ).toHaveValue("COMPRA, RETIRO");
  // ...y su ayuda explica el formato.
  await page.getByRole("button", { name: "Ayuda del operador: está en categoría" }).first().click();
  await expect(page.getByTestId("rule-operator-help-content")).toContainText("separados por comas");
  await page.keyboard.press("Escape");

  // La guía lista todos los operadores.
  const guide = page.getByTestId("rule-operator-guide");
  await guide.getByText(/Cómo funcionan los operadores/).click();
  for (const operator of ["gt", "gte", "lt", "lte", "eq", "neq", "between", "in"]) {
    await expect(guide.getByTestId(`rule-operator-guide-${operator}`)).toBeVisible();
  }

  await request.delete(`${baseURL}/api/v0/resolution-method-catalog/${methodId}`, { headers });
});
