import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * Selección de modelo LLM por elemento, de punta a punta por nginx:
 * catálogo (ConfigMap) -> selector en Configuración -> versión guardada ->
 * selector en "Nueva prueba" -> alerta procesada con el despliegue efectivo
 * registrado en cada paso y visible en el detalle de la alerta.
 */
test.setTimeout(600_000);

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const managerEmail = process.env.E2E_MANAGER_EMAIL;
const managerPassword = process.env.E2E_MANAGER_PASSWORD;
const channelManagerEmail = process.env.E2E_CHANNEL_MANAGER_EMAIL;
const channelManagerPassword = process.env.E2E_CHANNEL_MANAGER_PASSWORD;
const workflowTimeoutMs = Number(process.env.E2E_WORKFLOW_TIMEOUT ?? "300") * 1000;
const FIXTURE = resolve(process.cwd(), "e2e/fixtures/muestra_total_aria_head5.csv");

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

async function waitForOperation(api: APIRequestContext, headers: Json, operationId?: string) {
  if (!operationId) return;
  await expect
    .poll(
      async () => {
        const response = await api.get(`${baseURL}/api/v0/async-operations/${operationId}/poll`, {
          headers,
        });
        const operation = (await response.json()) as { done: boolean; status: string };
        return operation.done ? operation.status : "RUNNING";
      },
      { timeout: 120_000, intervals: [2_000] },
    )
    .toBe("SUCCEEDED");
}

function oneRowDataset(): Buffer {
  const [header, firstRow] = readFileSync(FIXTURE, "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  return Buffer.from(`${header}\n${firstRow}\n`, "utf8");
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

test("modelo LLM por elemento: catálogo, configuración, prueba y deployment efectivo", async ({
  page,
  request,
}) => {
  test.skip(
    !managerEmail || !managerPassword || !channelManagerEmail || !channelManagerPassword,
    "Define E2E_MANAGER_* y E2E_CHANNEL_MANAGER_*.",
  );
  const managerToken = await login(request, managerEmail!, managerPassword!);
  const channelToken = await login(request, channelManagerEmail!, channelManagerPassword!);
  const headers = { Authorization: `Bearer ${managerToken}` };
  const channelHeaders = { Authorization: `Bearer ${channelToken}` };

  // 1. El catálogo viene del ConfigMap (solo lectura) y lista todos los elementos.
  const catalogResponse = await request.get(`${baseURL}/api/v0/llm-catalog`, { headers });
  expect(catalogResponse.ok(), await catalogResponse.text()).toBeTruthy();
  const catalog = (await catalogResponse.json()) as {
    entries: { name: string; deployment: string }[];
    elements: { element: string; group: string }[];
  };
  const principal = catalog.entries.find((entry) => entry.name === "GPT-5.2");
  const alterno = catalog.entries.find((entry) => entry.name === "GPT-5 mini");
  expect(
    principal && alterno,
    "LLM_CATALOG local debe traer 'GPT-5.2' y 'GPT-5 mini'",
  ).toBeTruthy();
  expect(catalog.elements.map((e) => e.element)).toEqual(
    expect.arrayContaining([
      "profiling",
      "detector",
      "detector_adversarial",
      "classification",
      "adversarial",
      "analyst",
      "executor",
      "report",
      "judge",
      "history_research",
      "assistant_chat",
      "optimizer",
      "agent_drafts",
    ]),
  );
  expect((await request.post(`${baseURL}/api/v0/llm-catalog`, { headers })).status()).toBe(405);

  // 2. Una configuración aislada, basada en la activa.
  const active = (await (
    await request.get(`${baseURL}/api/v0/configurations/active`, { headers: channelHeaders })
  ).json()) as Json;
  const configName = `E2E llm ${randomUUID()}`;
  // The model is chosen per segment. The seed copies the active segments as
  // they are (possibly all disabled): an alert that matches no channel lands in
  // the default segment the API adds to every version.
  const seedResponse = await request.post(`${baseURL}/api/v0/configurations`, {
    headers: channelHeaders,
    data: {
      name: configName,
      description: "Configuración aislada para la selección de modelo LLM.",
      general: active.general,
      infra: active.infra,
      test: active.test,
      segments: active.segments,
    },
  });
  expect(seedResponse.status(), await seedResponse.text()).toBe(201);
  const seed = (await seedResponse.json()) as Json;
  expect(Object.keys(seed.segments)).toContain("_default");
  expect(seed.segments._default.enabled).toBe(true);

  // Un nombre fuera del catálogo se rechaza al guardar (422), sin versión nueva.
  const invalid = await request.post(`${baseURL}/api/v0/configurations`, {
    headers: channelHeaders,
    data: {
      name: seed.name,
      configuration_id: seed.configuration_id,
      based_on_version: seed.version,
      general: { ...seed.general, llm_selection: { detector: "inexistente" } },
      infra: seed.infra,
      test: seed.test,
      segments: seed.segments,
    },
  });
  expect(invalid.status(), await invalid.text()).toBe(422);

  // 3. UI: el channel manager elige el modelo de cada etapa en su segmento
  //    (Agente) y el del juez en Evaluación; General ya no tiene selectores.
  await authenticatePage(page, channelToken);
  await openConfiguration(page, configName);
  await page.getByRole("button", { name: /Crear nueva versión basada en/ }).click();
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  const segmentButtons = page.getByTestId("agent-segment-picker").getByRole("button");
  const segmentCount = await segmentButtons.count();
  expect(segmentCount).toBeGreaterThan(0);
  for (let index = 0; index < segmentCount; index += 1) {
    await segmentButtons.nth(index).click();
    await page.getByTestId("pipeline-stage-deterministic").click();
    await expect(page.getByTestId("llm-select-assistant_chat")).toHaveCount(0);
    await expect(page.getByTestId("llm-select-optimizer")).toHaveCount(0);
    const deterministic = page.getByTestId("pipeline-stage-deterministic");
    await deterministic.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("pipeline-stage-profiling")).toHaveAttribute(
      "aria-current",
      "step",
    );
    await page.getByTestId("pipeline-stage-detector").click();
    await expect(page.getByTestId("llm-select-detector")).toBeVisible();
    await expect(page.getByTestId("llm-select-detector")).toHaveValue("");
    if (index === 0) {
      const labels = page.getByPlaceholder("detected, not-detected");
      await labels.fill("fraud-detected, not-fraud ");
      await expect(labels).toHaveValue("fraud-detected, not-fraud ");
      await labels.press("Tab");
      await expect(labels).toHaveValue("fraud-detected, not-fraud");
      const prompt = page.getByPlaceholder(/Ej: Evalúa si la alerta/);
      const [labelsBox, modelBox, promptBox] = await Promise.all([
        labels.boundingBox(),
        page.getByTestId("llm-select-detector").boundingBox(),
        prompt.boundingBox(),
      ]);
      expect(modelBox!.y).toBeGreaterThan(labelsBox!.y);
      expect(modelBox!.y + modelBox!.height).toBeLessThan(promptBox!.y);
      const watchlist = page.getByRole("switch", { name: "Listas negras y blancas" });
      if (!(await watchlist.isChecked())) await watchlist.click();
      await expect(watchlist).toBeChecked();
      await watchlist.click();
      await expect(watchlist).not.toBeChecked();
    }
    await page.getByTestId("llm-select-detector").selectOption("GPT-5 mini");
    // History research and report are also chosen in the segment, in the stage
    // they affect: here only the first segment gets them (the rest inherit).
    await expect(page.getByTestId("llm-element-detector")).toHaveAttribute(
      "title",
      /Solo para el segmento/,
    );
    if (index === 0) {
      await expect(page.getByTestId("llm-select-history_research")).toHaveValue("");
      await page.getByTestId("llm-select-history_research").selectOption("GPT-5 mini");
      await page.getByTestId("pipeline-stage-executor").click();
      await expect(page.getByTestId("llm-select-report")).toHaveValue("");
      await page.getByTestId("llm-select-report").selectOption("GPT-5 mini");
    } else {
      await expect(page.getByTestId("llm-select-history_research")).toHaveValue("");
    }
  }
  // 16.14/16.16: assistant and optimizer models are global (Asistente y
  // optimizador), never part of a configuration version's Agente tab.
  await expect(page.getByTestId("assistant-models")).toHaveCount(0);
  await expect(page.getByTestId("llm-select-assistant_chat")).toHaveCount(0);
  await expect(page.getByTestId("llm-select-optimizer")).toHaveCount(0);
  // 16.15: the profiling model sits beside the prompt mode, not in the header.
  await page.getByTestId("pipeline-stage-profiling").click();
  await expect(page.getByTestId("llm-select-profiling")).toHaveCount(0);
  await page.getByTestId("pipeline-stage-classification").click();
  const classificationPrompt = page.getByPlaceholder(/Ej: Clasifica la alerta/);
  // Highlighting only exists for {variables}; the copied prompt may have none.
  const originalPrompt = await classificationPrompt.inputValue();
  await classificationPrompt.fill("Clasifica {perfil_usuario}");
  const promptMetrics = await classificationPrompt.evaluate((textarea) => {
    const pre = textarea.parentElement?.querySelector("pre");
    const token = pre?.querySelector("span");
    return {
      tokenWeight: token ? getComputedStyle(token).fontWeight : null,
      textWeight: pre ? getComputedStyle(pre).fontWeight : null,
      textareaGutter: getComputedStyle(textarea).scrollbarGutter,
      preGutter: pre ? getComputedStyle(pre).scrollbarGutter : null,
    };
  });
  expect(promptMetrics.tokenWeight).toBe(promptMetrics.textWeight);
  expect(promptMetrics.textareaGutter).toBe(promptMetrics.preGutter);
  await classificationPrompt.fill(originalPrompt);
  await page.getByRole("button", { name: "Evaluación", exact: true }).click();
  // The judge is the segment's too (first segment only; the others inherit).
  const evaluationSegments = page.getByTestId("evaluation-segment-picker").getByRole("button");
  expect(await evaluationSegments.count()).toBe(segmentCount);
  await evaluationSegments.nth(0).click();
  await expect(page.getByTestId("llm-select-judge")).toHaveValue("");
  await page.getByTestId("llm-select-judge").selectOption("GPT-5.2");
  if (segmentCount > 1) {
    await evaluationSegments.nth(1).click();
    await expect(page.getByTestId("llm-select-judge")).toHaveValue("");
  }
  await page.getByRole("button", { name: "Crear versión", exact: true }).click();
  await page.getByRole("textbox", { name: "Escribe CONFIRMAR para guardar" }).fill("CONFIRMAR");
  await page.getByRole("button", { name: "Confirmar y guardar", exact: true }).click();

  const segmentDetectors = (detail: Json) =>
    Object.values(detail.segments as Record<string, Json>).map(
      (segment) => segment.agent.llm_selection?.detector ?? null,
    );
  await expect
    .poll(
      async () => {
        const versions = (await (
          await request.get(
            `${baseURL}/api/v0/configurations/${encodeURIComponent(seed.configuration_id)}`,
            { headers: channelHeaders },
          )
        ).json()) as Json[];
        const latest = versions.reduce((a, b) => (b.version > a.version ? b : a));
        if (latest.version === seed.version) return null;
        const detail = (await (
          await request.get(
            `${baseURL}/api/v0/configurations/${encodeURIComponent(seed.configuration_id)}/versions/${latest.version}`,
            { headers: channelHeaders },
          )
        ).json()) as Json;
        const segments = Object.values(detail.segments as Record<string, Json>);
        const [first, ...others] = segments.map((segment) => segment.agent.llm_selection ?? {});
        return {
          // Version-wide: nothing chosen for the per-segment elements.
          versionLevel: ["judge", "report", "history_research"].map(
            (element) => detail.general.llm_selection?.[element] ?? null,
          ),
          first: [first.history_research, first.report, first.judge],
          othersInherit: others.every(
            (selection) => !selection.history_research && !selection.report && !selection.judge,
          ),
          detectors: segmentDetectors(detail),
        };
      },
      { timeout: 60_000, intervals: [1_500] },
    )
    .toEqual({
      versionLevel: [null, null, null],
      first: ["GPT-5 mini", "GPT-5 mini", "GPT-5.2"],
      othersInherit: true,
      detectors: Array(segmentCount).fill("GPT-5 mini"),
    });
  const versionsNow = (await (
    await request.get(
      `${baseURL}/api/v0/configurations/${encodeURIComponent(seed.configuration_id)}`,
      { headers: channelHeaders },
    )
  ).json()) as Json[];
  const savedVersion = Math.max(...versionsNow.map((v) => v.version));

  // La selección persiste al recargar; el manager ya no ve los selectores en General.
  await page.reload();
  await openConfiguration(page, configName);
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  await page.getByTestId("pipeline-stage-detector").click();
  await expect(page.getByTestId("llm-select-detector")).toHaveValue("GPT-5 mini");
  await page.getByRole("button", { name: "Evaluación", exact: true }).click();
  await page.getByTestId("evaluation-segment-picker").getByRole("button").nth(0).click();
  await expect(page.getByTestId("llm-select-judge")).toHaveValue("GPT-5.2");
  await page.getByRole("button", { name: "Agente", exact: true }).click();
  await page.getByTestId("agent-segment-picker").getByRole("button").nth(0).click();
  await page.getByTestId("pipeline-stage-detector").click();
  await expect(page.getByTestId("llm-select-history_research")).toHaveValue("GPT-5 mini");
  await page.getByTestId("pipeline-stage-executor").click();
  await expect(page.getByTestId("llm-select-report")).toHaveValue("GPT-5 mini");
  const managerPage = await page.context().newPage();
  await authenticatePage(managerPage, managerToken);
  await openConfiguration(managerPage, configName);
  await managerPage.getByRole("button", { name: "General", exact: true }).click();
  await expect(managerPage.getByTestId("llm-select-detector")).toHaveCount(0);
  await expect(managerPage.getByText("Modelo de lenguaje por elemento")).toHaveCount(0);
  await managerPage.close();

  // 4. UI: "Nueva prueba" con la versión guardada y un modelo elegido para el perfilamiento.
  const datasetName = `E2E_llm_${randomUUID().slice(0, 8)}`;
  const upload = await request.post(`${baseURL}/api/v0/datasets`, {
    headers,
    multipart: {
      file: { name: `${datasetName}.csv`, mimeType: "text/csv", buffer: oneRowDataset() },
    },
  });
  expect([200, 201, 202], await upload.text()).toContain(upload.status());
  await waitForOperation(request, headers, ((await upload.json()) as Json).async_operation_id);

  try {
    await expect
      .poll(
        async () => {
          const response = await request.get(`${baseURL}/api/v0/datasets/${datasetName}/summary`, {
            headers,
          });
          return response.ok() ? ((await response.json()) as Json).status : "PENDING";
        },
        { timeout: 120_000, intervals: [2_000] },
      )
      .toBe("READY");

    const testerPage = await page.context().newPage();
    testerPage.setDefaultTimeout(30_000);
    // Testing no está en la navegación del rol manager: lo opera el channel manager.
    await authenticatePage(testerPage, channelToken);
    await testerPage.goto(
      `/testing?configurationId=${encodeURIComponent(seed.configuration_id)}&version=${savedVersion}`,
    );
    const drawer = testerPage.getByTestId("side-drawer");
    await expect(drawer).toBeVisible({ timeout: 20_000 });
    await testerPage.getByPlaceholder("Ej: Regresión semanal").fill(`E2E llm ${datasetName}`);
    await drawer
      .locator("select")
      .filter({ has: testerPage.locator(`option[value="${datasetName}"]`) })
      .selectOption(datasetName);
    await testerPage.getByPlaceholder("Todas las filas").fill("1");
    await testerPage.getByTestId("toggle-model-overrides").click();
    // Los pasos del workflow se listan; el resto de componentes no aplica a una prueba.
    await expect(testerPage.getByTestId("run-llm-select-profiling")).toBeVisible();
    await expect(testerPage.getByTestId("run-llm-select-judge")).toHaveCount(0);
    await testerPage.getByTestId("run-llm-select-profiling").selectOption("GPT-5.2");
    const startResponse = testerPage.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v0/test-runs") && response.request().method() === "POST",
    );
    await testerPage.getByRole("button", { name: "Iniciar prueba" }).click();
    const started = await startResponse;
    expect(started.status(), await started.text()).toBe(202);
    expect(started.request().postDataJSON().config.model_overrides).toEqual({
      profiling: "GPT-5.2",
    });
    const runId = ((await started.json()) as { test_run_id: string }).test_run_id;

    await expect
      .poll(
        async () =>
          (
            (await (
              await request.get(`${baseURL}/api/v0/test-runs/${runId}`, { headers })
            ).json()) as Json
          ).status,
        { timeout: workflowTimeoutMs, intervals: [3_000] },
      )
      .toMatch(/COMPLETED|FAILED/);
    const run = (await (
      await request.get(`${baseURL}/api/v0/test-runs/${runId}`, { headers })
    ).json()) as Json;
    expect(run.config.model_overrides).toEqual({ profiling: "GPT-5.2" });
    expect(run.cases).toHaveLength(1);
    const detail = (await (
      await request.get(
        `${baseURL}/api/v0/test-runs/${runId}/cases/${run.cases[0].workflow_execution_id}`,
        { headers },
      )
    ).json()) as { alert_id: string; steps: { step_name: string; output: Json | null }[] };

    // 5. Cada paso con LLM registra el deployment efectivo y de dónde salió.
    const llmOf = (step: string) => detail.steps.find((s) => s.step_name === step)?.output?.llm;
    expect(llmOf("profiling")).toMatchObject({
      name: "GPT-5.2",
      deployment: principal!.deployment,
      source: "override",
    });
    expect(llmOf("detector")).toMatchObject({
      name: "GPT-5 mini",
      deployment: alterno!.deployment,
      source: "configuration",
    });
    expect(llmOf("detector_adversarial")).toMatchObject({ name: null, source: "default" });

    // 6. El detalle de la alerta muestra el modelo de cada paso.
    await authenticatePage(page, managerToken);
    await page.goto(`/alerta/${detail.alert_id}`);
    await page.getByRole("button", { name: "Razonamiento del agente" }).click();
    const badges = page.getByTestId("step-llm");
    await expect(badges.first()).toBeVisible({ timeout: 30_000 });
    await expect(badges.filter({ hasText: "GPT-5.2" }).first()).toBeVisible();
    await expect(badges.filter({ hasText: "GPT-5 mini" }).first()).toBeVisible();
  } finally {
    await request.delete(`${baseURL}/api/v0/datasets/${datasetName}`, { headers });
  }
});
