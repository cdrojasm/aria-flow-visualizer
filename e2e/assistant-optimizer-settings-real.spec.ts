import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

type Settings = Record<string, boolean | number | string | string[] | null> & {
  assistant_max_message_chars: number;
};
type Auth = { access_token: string };

async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return response.json() as Promise<Auth>;
}

async function settings(api: APIRequestContext, token: string) {
  const response = await api.get("/api/v0/assistant-optimizer-settings", {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.ok(), `lectura H2: ${await response.text()}`).toBeTruthy();
  return response.json() as Promise<Settings>;
}

async function authenticatePage(page: Page, token: string) {
  await page.addInitScript((value) => localStorage.setItem("aria.auth.accessToken", value), token);
}

test("H2 real: guarda ajustes del asistente y registra el historial", async ({ page, request }) => {
  const email = process.env.E2E_MANAGER_EMAIL;
  const password = process.env.E2E_MANAGER_PASSWORD;
  test.skip(!email || !password, "Define E2E_MANAGER_EMAIL y E2E_MANAGER_PASSWORD.");

  const manager = await login(request, email!, password!);
  const original = await settings(request, manager.access_token);
  const headers = { Authorization: `Bearer ${manager.access_token}` };
  const next = {
    ...original,
    assistant_max_message_chars: original.assistant_max_message_chars === 7_999 ? 7_998 : 7_999,
  };

  try {
    await authenticatePage(page, manager.access_token);
    await page.goto("/configuracion");
    await page.getByRole("button", { name: "Asistente y optimizador" }).click();
    await page.getByRole("button", { name: "Asistente ARIA", exact: true }).click();
    const assistantSection = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Asistente" }),
    });
    await expect(assistantSection).toBeVisible();
    await assistantSection
      .locator('input[type="number"]')
      .first()
      .fill(String(next.assistant_max_message_chars));
    await assistantSection.getByRole("button", { name: "Guardar sección" }).click();

    await expect
      .poll(async () => (await settings(request, manager.access_token)).assistant_max_message_chars)
      .toBe(next.assistant_max_message_chars);
    const history = await request.get("/api/v0/assistant-optimizer-settings/changes?limit=1", {
      headers,
    });
    expect(history.ok(), `historial H2: ${await history.text()}`).toBeTruthy();
    const [latest] = (await history.json()) as {
      changed_by: string;
      changes: { path: string }[];
    }[];
    expect(latest.changed_by).toBe(email);
    expect(latest.changes.map(({ path }) => path)).toContain("assistant_max_message_chars");
  } finally {
    const restored = await request.put("/api/v0/assistant-optimizer-settings", {
      headers,
      data: { settings: original },
    });
    expect(restored.ok(), `restauración H2: ${await restored.text()}`).toBeTruthy();
  }
});

test("H2 real: guarda los reintentos ante fallos reintentables del optimizador", async ({
  page,
  request,
}) => {
  const email = process.env.E2E_MANAGER_EMAIL;
  const password = process.env.E2E_MANAGER_PASSWORD;
  test.skip(!email || !password, "Define E2E_MANAGER_EMAIL y E2E_MANAGER_PASSWORD.");

  const manager = await login(request, email!, password!);
  const original = await settings(request, manager.access_token);
  const headers = { Authorization: `Bearer ${manager.access_token}` };
  expect(typeof original.optimizer_max_retryable_failures).toBe("number");
  const next = original.optimizer_max_retryable_failures === 3 ? 4 : 3;

  try {
    await authenticatePage(page, manager.access_token);
    await page.goto("/configuracion");
    await page.getByRole("button", { name: "Asistente y optimizador" }).click();
    await page.getByRole("button", { name: "Agente optimizador", exact: true }).click();
    const optimizerSection = page.locator("section").filter({
      has: page.getByRole("heading", { name: /^Optimizador\b/ }),
    });
    await expect(optimizerSection).toBeVisible();
    await optimizerSection
      .locator("div")
      .filter({ has: page.getByText("Reintentos ante fallos reintentables", { exact: true }) })
      .last()
      .locator('input[type="number"]')
      .fill(String(next));
    await optimizerSection.getByRole("button", { name: "Guardar sección" }).click();

    await expect
      .poll(
        async () =>
          (await settings(request, manager.access_token)).optimizer_max_retryable_failures,
      )
      .toBe(next);
  } finally {
    const restored = await request.put("/api/v0/assistant-optimizer-settings", {
      headers,
      data: { settings: original },
    });
    expect(restored.ok(), `restauración H2: ${await restored.text()}`).toBeTruthy();
  }
});

test("16.16 real: los modelos del asistente y del optimizador son globales y se auditan", async ({
  page,
  request,
}) => {
  const email = process.env.E2E_MANAGER_EMAIL;
  const password = process.env.E2E_MANAGER_PASSWORD;
  test.skip(!email || !password, "Define E2E_MANAGER_EMAIL y E2E_MANAGER_PASSWORD.");

  const manager = await login(request, email!, password!);
  const headers = { Authorization: `Bearer ${manager.access_token}` };
  const catalogResponse = await request.get("/api/v0/llm-catalog", { headers });
  expect(catalogResponse.ok(), await catalogResponse.text()).toBeTruthy();
  const entries = ((await catalogResponse.json()) as { entries: { name: string }[] }).entries;
  test.skip(entries.length < 2, "LLM_CATALOG local necesita al menos dos modelos.");
  const original = await settings(request, manager.access_token);
  const pick = (current: unknown) =>
    entries.find((entry) => entry.name !== current)?.name ?? entries[0].name;
  const assistantModel = pick(original.assistant_chat_llm);
  const optimizerModel = pick(original.optimizer_llm);

  try {
    await authenticatePage(page, manager.access_token);
    await page.goto("/configuracion");
    await page.getByRole("button", { name: "Asistente y optimizador" }).click();
    const tabs = page.getByRole("navigation", { name: "Asistente y optimizador" });
    await expect(tabs.getByRole("button", { name: "Agente optimizador" })).toBeVisible();
    await expect(tabs.getByRole("button", { name: "Asistente ARIA" })).toBeVisible();

    // Agente optimizador: solo el modelo del optimizador.
    await tabs.getByRole("button", { name: "Agente optimizador" }).click();
    const optimizerSections = page.getByRole("navigation", {
      name: "Secciones del agente optimizador",
    });
    await expect(optimizerSections.getByRole("button", { name: "General" })).toBeVisible();
    await expect(
      optimizerSections.getByRole("button", { name: "Muestreo de datos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Ver auditoría de ajustes del optimizador" }),
    ).toHaveAttribute("href", "/auditoria?entity_type=assistant_optimizer_settings");
    await optimizerSections.getByRole("button", { name: "Muestreo de datos" }).click();
    await expect(page.getByTestId("agent-settings-section-sampler")).toBeVisible();
    await optimizerSections.getByRole("button", { name: "General" }).click();
    await expect(page.getByTestId("llm-select-assistant_chat")).toHaveCount(0);
    await page.getByTestId("llm-select-optimizer").selectOption(optimizerModel);
    await page
      .getByTestId("agent-settings-section-optimizer")
      .getByRole("button", { name: "Guardar sección" })
      .click();
    await expect
      .poll(async () => (await settings(request, manager.access_token)).optimizer_llm)
      .toBe(optimizerModel);

    // Asistente ARIA: chat y borradores, sin el del optimizador.
    await tabs.getByRole("button", { name: "Asistente ARIA" }).click();
    await expect(page.getByTestId("llm-select-optimizer")).toHaveCount(0);
    await expect(page.getByTestId("llm-select-agent_drafts")).toBeVisible();
    await page.getByTestId("llm-select-assistant_chat").selectOption(assistantModel);
    await page
      .getByTestId("agent-settings-section-assistant")
      .getByRole("button", { name: "Guardar sección" })
      .click();
    await expect
      .poll(async () => (await settings(request, manager.access_token)).assistant_chat_llm)
      .toBe(assistantModel);

    // Global, no por versión: persiste al recargar y queda en el historial auditado.
    await page.reload();
    await page.getByRole("button", { name: "Asistente y optimizador" }).click();
    await page.getByRole("button", { name: "Asistente ARIA", exact: true }).click();
    await expect(page.getByTestId("llm-select-assistant_chat")).toHaveValue(assistantModel);
    const history = await request.get("/api/v0/assistant-optimizer-settings/changes?limit=2", {
      headers,
    });
    expect(history.ok(), await history.text()).toBeTruthy();
    const paths = ((await history.json()) as { changes: { path: string }[] }[]).flatMap((change) =>
      change.changes.map(({ path }) => path),
    );
    expect(paths).toEqual(expect.arrayContaining(["assistant_chat_llm", "optimizer_llm"]));
  } finally {
    const restored = await request.put("/api/v0/assistant-optimizer-settings", {
      headers,
      data: { settings: original },
    });
    expect(restored.ok(), `restauración 16.16: ${await restored.text()}`).toBeTruthy();
  }
});
