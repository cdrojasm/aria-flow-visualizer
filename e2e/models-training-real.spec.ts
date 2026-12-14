import { expect, test, type APIRequestContext } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

import {
  BASE_URL,
  TRAINING_DATASET,
  expectJson,
  provisionDataAnalyst,
  uploadDatasetInParts,
  waitForOperation as waitForOperationWith,
  type Model,
} from "./model-training-helpers";

test.describe.configure({ mode: "serial" });
test.setTimeout(1_200_000);

let api: APIRequestContext | undefined;
let bootstrapApi: APIRequestContext | undefined;
let accessToken: string | undefined;
let managerAccessToken: string | undefined;
let datasetName: string | undefined;
let modelId: string | undefined;
let previousActiveModelId: string | undefined;

const authHeaders = () => ({ Authorization: `Bearer ${accessToken}` });
const waitForOperation = (id: string) => waitForOperationWith(api!, id, authHeaders());

async function cleanResources() {
  if (!api || !accessToken) return;
  if (modelId) {
    if (previousActiveModelId && managerAccessToken) {
      await api.post(`/api/v0/models/${encodeURIComponent(previousActiveModelId)}/activate`, {
        headers: { Authorization: `Bearer ${managerAccessToken}` },
      });
    }
    const response = await api.delete(`/api/v0/models/${encodeURIComponent(modelId)}`, {
      headers: authHeaders(),
    });
    if (response.ok()) modelId = undefined;
  }
  if (datasetName) {
    const response = await api.delete(`/api/v0/datasets/${encodeURIComponent(datasetName)}`, {
      headers: authHeaders(),
    });
    if (response.ok()) {
      const deletion = (await response.json()) as { async_operation_id: string | null };
      if (deletion.async_operation_id) await waitForOperation(deletion.async_operation_id);
      datasetName = undefined;
    }
  }
}

test.beforeAll(async ({ playwright }) => {
  api = await playwright.request.newContext({ baseURL: BASE_URL });
  let email = process.env.E2E_MODEL_EMAIL;
  let password = process.env.E2E_MODEL_PASSWORD;
  if (!email || !password) {
    const provisioned = await provisionDataAnalyst(playwright);
    ({ email, password } = provisioned);
    bootstrapApi = provisioned.bootstrapApi;
  }
  await expect
    .poll(
      async () => {
        try {
          return (await api!.get("/health")).ok();
        } catch {
          return false;
        }
      },
      { timeout: 120_000, intervals: [500, 1_000, 2_000] },
    )
    .toBe(true);
  const login = await expectJson<{ access_token: string }>(
    await api.post("/api/v0/auth/login", { data: { email, password } }),
    "login real para E05",
  );
  accessToken = login.access_token;
  const managerEmail = process.env.E2E_MANAGER_EMAIL;
  const managerPassword = process.env.E2E_MANAGER_PASSWORD;
  if (managerEmail && managerPassword) {
    const managerLogin = await expectJson<{ access_token: string }>(
      await api.post("/api/v0/auth/login", {
        data: { email: managerEmail, password: managerPassword },
      }),
      "login manager para activar el modelo E05",
    );
    managerAccessToken = managerLogin.access_token;
  }
});

test.afterAll(async () => {
  try {
    await cleanResources();
  } finally {
    await bootstrapApi?.dispose();
    await api?.dispose();
  }
});

test("E05 API/UI real: entrena, activa y prueba un modelo con su contrato versionado", async ({
  page,
  playwright,
}) => {
  // Keep the 20-minute budget for real model training, but fail quickly when
  // a UI control is missing instead of letting a click/fill wait the whole test.
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(30_000);
  expect(accessToken).toBeTruthy();
  const existingModels = await expectJson<Model[]>(
    await api!.get("/api/v0/models", { headers: authHeaders() }),
    "consultar modelos antes de E05",
  );
  previousActiveModelId = existingModels.find((model) => model.active)?.id;
  const source = await readFile(TRAINING_DATASET);
  const filename = `e05_model_${Date.now()}_${randomBytes(3).toString("hex")}.csv`;
  datasetName = filename.replace(/\.csv$/i, "");
  const upload = await expectJson<{ name: string; async_operation_id: string | null }>(
    await uploadDatasetInParts(api!, filename, source, authHeaders()),
    "subir dataset sanitizado real de E05",
  );
  expect(upload.name).toBe(datasetName);
  if (upload.async_operation_id) await waitForOperation(upload.async_operation_id);
  const summary = await expectJson<{
    status: string;
    total_rows: number;
    available_fields: string[];
  }>(
    await api!.get(`/api/v0/datasets/${encodeURIComponent(datasetName)}/summary`, {
      headers: authHeaders(),
    }),
    "verificar dataset listo para E05",
  );
  expect(summary.status).toBe("READY");
  expect(summary.total_rows).toBeGreaterThanOrEqual(100);
  expect(summary.available_fields).toEqual(
    expect.arrayContaining([
      "marcacion_final",
      "eventtype",
      "channel",
      "amount_value",
      "biocatch_score",
    ]),
  );

  const tag = `e05-real-${Date.now()}`;
  const created = await expectJson<Model>(
    await api!.post("/api/v0/models", {
      headers: authHeaders(),
      data: {
        tag,
        description: "E05 E2E entrenamiento y scoring real",
        dataset_name: datasetName,
        target_field: "marcacion_final",
        positive_labels: ["risk", "risk-suspected"],
        feature_transforms: [
          { field: "eventtype", kind: "categorical", reference_field: null, top_n: 30 },
          { field: "channel", kind: "categorical", reference_field: null, top_n: 30 },
          { field: "amount_value", kind: "numeric", reference_field: null, top_n: 30 },
          { field: "biocatch_score", kind: "numeric", reference_field: null, top_n: 30 },
        ],
        training_config: {
          n_estimators: 60,
          max_depth: 3,
          learning_rate: 0.08,
          subsample: 0.8,
          colsample_bytree: 0.8,
          reg_lambda: 1,
          min_child_weight: 1,
          scale_pos_weight: null,
          early_stopping_rounds: 8,
          split_strategy: "stratified",
          time_field: "fecha_transaccion",
          timezone: "America/Bogota",
        },
      },
    }),
    "crear modelo con contrato E05",
  );
  modelId = created.id;
  expect(created.feature_transforms.map((field) => field.field)).toEqual([
    "eventtype",
    "channel",
    "amount_value",
    "biocatch_score",
  ]);

  const training = await expectJson<{ async_operation_id: string }>(
    await api!.post(`/api/v0/models/${encodeURIComponent(modelId)}/train`, {
      headers: authHeaders(),
    }),
    "encolar entrenamiento real E05",
  );
  await waitForOperation(training.async_operation_id);
  await expect
    .poll(
      async () =>
        (
          (await (
            await api!.get(`/api/v0/models/${encodeURIComponent(modelId)}`, {
              headers: authHeaders(),
            })
          ).json()) as Model
        ).status,
      { timeout: 120_000 },
    )
    .toBe("READY");
  expect(managerAccessToken, "E05 requiere un usuario manager para activar el modelo").toBeTruthy();
  const active = await expectJson<Model>(
    await api!.post(`/api/v0/models/${encodeURIComponent(modelId)}/activate`, {
      headers: { Authorization: `Bearer ${managerAccessToken}` },
    }),
    "activar modelo E05",
  );
  expect(active.active).toBe(true);

  const sampleResponse = await api!.get(
    `/api/v0/datasets/${encodeURIComponent(datasetName)}/rows?offset=0&limit=1`,
    { headers: authHeaders() },
  );
  const sampleBody = await expectJson<{ rows: Record<string, unknown>[] }>(
    sampleResponse,
    "leer registro real de prueba E05",
  );
  const sample = sampleBody.rows[0];
  await page.addInitScript(
    (token: string) => localStorage.setItem("aria.auth.accessToken", token),
    accessToken!,
  );
  await page.goto("/modelos");
  await expect(page.getByRole("heading", { name: "Modelos", level: 1 })).toBeVisible();
  const modelRow = page.getByRole("row").filter({ hasText: tag });
  await expect(modelRow).toBeVisible();
  await modelRow.getByRole("button", { name: "Ver" }).click();
  await page.getByRole("button", { name: "Probar contrato" }).click();
  await expect(page.getByRole("heading", { name: "Prueba del contrato del modelo" })).toBeVisible();
  for (const field of ["eventtype", "channel", "amount_value", "biocatch_score"]) {
    await page.getByLabel(field).fill(String(sample[field] ?? ""));
  }
  await page.getByRole("button", { name: "Puntuar registro" }).click();
  await expect(page.getByText(/Score calibrado/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/%/).first()).toBeVisible();
  const scored = await expectJson<{ score: number; model_id: string }>(
    await api!.post(`/api/v0/models/${encodeURIComponent(modelId)}/score`, {
      headers: authHeaders(),
      data: { row: sample },
    }),
    "puntuar por contrato usando el API real",
  );
  expect(scored.model_id).toBe(modelId);
  expect(scored.score).toBeGreaterThanOrEqual(0);
  expect(scored.score).toBeLessThanOrEqual(1);

  // Asistente "Nuevo modelo" (REQ-C): objetivo sugerido por el esquema activo y
  // pasos con terminología "Variables". No guarda ni entrena nada.
  const activeSchemaResponse = await api!.get("/api/v0/alert-schema/active", {
    headers: authHeaders(),
  });
  const activeSchema = activeSchemaResponse.ok()
    ? ((await activeSchemaResponse.json()) as {
        version: number;
        fields: { field: string; field_name: string; is_label: boolean; is_history: boolean }[];
      } | null)
    : null;
  const schemaHasLabel = !!activeSchema?.fields.some((f) => f.is_label && !f.is_history);
  await page.evaluate(() => localStorage.removeItem("aria.model-training.draft.v1"));
  await page.goto("/modelos");
  await page.getByRole("button", { name: "Nuevo modelo" }).click();
  const steps = page.getByRole("navigation", { name: "Pasos del entrenamiento" });
  for (const name of ["Datos y objetivo", "Variables", "XGBoost", "Revisión"])
    await expect(steps.getByRole("button", { name })).toBeVisible();
  await page.getByPlaceholder("xgboost-historico-v1").fill(`e05-wizard-${Date.now()}`);
  await page
    .locator("select")
    .filter({ has: page.locator("option", { hasText: "Selecciona un dataset" }) })
    .selectOption(datasetName!);
  const targetSelect = page.getByTestId("target-select");
  await expect(
    targetSelect.locator("option", { hasText: "marcacion_final" }).first(),
  ).toBeAttached();
  if (schemaHasLabel) {
    // Sugerir, no imponer: el resto de campos sigue disponible.
    await expect(targetSelect.getByTestId("target-suggested").first()).toBeAttached();
    await expect(targetSelect.locator("option", { hasText: "channel" })).toBeAttached();
    await targetSelect.selectOption("channel");
    await expect(page.getByTestId("target-not-label")).toContainText(`v${activeSchema!.version}`);
  }
  await targetSelect.selectOption("marcacion_final");
  await page.getByText("risk-suspected").first().waitFor();

  // Paso 1: sin nombre/clase positiva el botón explica qué falta (REQ-F).
  const continueButton = page.getByRole("button", { name: "Continuar" });
  await expect(continueButton).toBeDisabled();
  await expect(page.getByTestId("wizard-step0-hint")).toContainText("Falta: clase positiva");
  await page
    .locator("label:has(input[type=checkbox])")
    .filter({ hasText: /^\s*risk\s*·/ })
    .first()
    .locator("input")
    .check();
  await expect(page.getByTestId("wizard-step0-hint")).toHaveCount(0);
  await continueButton.click();

  // Paso Variables: la generación es una revisión, no crea nada por sí sola.
  await expect(page.getByTestId("fe-active-banner")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("fe-menu-button").click();
  await page.getByTestId("fe-menu-preview").click();
  await page.getByRole("button", { name: "Buscar datasets compatibles" }).click();
  const compatibleDataset = page.getByLabel("Dataset compatible con el esquema");
  await expect(compatibleDataset.locator("option", { hasText: datasetName! })).toBeAttached();
  await expect(page.getByTestId("fe-compatible-schema-reason")).toContainText(
    `esquema activo v${activeSchema!.version}`,
  );
  // The picker starts on the first compatible dataset, not necessarily ours.
  await compatibleDataset.selectOption(datasetName!);
  const sampleRequest = page.waitForRequest(
    (request) =>
      request.url().includes(`/datasets/${encodeURIComponent(datasetName!)}/rows`) &&
      request.method() === "GET",
  );
  await page.getByRole("button", { name: "Usar muestra compatible (hasta 20 filas)" }).click();
  const sampleUrl = new URL((await sampleRequest).url());
  expect(sampleUrl.searchParams.get("limit")).toBe("20");
  await page.getByTestId("fe-back-to-variables").click();
  await page.getByTestId("fe-generate").click();
  const review = page.getByTestId("fe-generate-review");
  await expect(review).toBeVisible();
  await expect(page.locator('[data-testid^="fe-variable-item-"]')).toHaveCount(0);
  // El objetivo nunca se puede marcar; los sospechosos llegan sin marcar con motivo.
  const targetCheck = review.getByTestId("fe-gen-check-marcacion_final");
  if (await targetCheck.count()) await expect(targetCheck).toBeDisabled();
  const suspects = review.locator('[data-level="suspect"], [data-level="exclude"]');
  for (const row of await suspects.all()) {
    await expect(row.locator('input[type="checkbox"]')).not.toBeChecked();
    await expect(row.locator('[data-testid^="fe-gen-reason-"]')).not.toBeEmpty();
  }
  await review.getByTestId("fe-gen-cancel").click();
  await expect(review).toHaveCount(0);
  await page.evaluate(() => localStorage.removeItem("aria.model-training.draft.v1"));

  await test.info().attach("E05 modelo real", {
    body: Buffer.from(
      JSON.stringify(
        {
          dataset: datasetName,
          rows: summary.total_rows,
          model_id: modelId,
          status: active.status,
          active: active.active,
          score: scored.score,
        },
        null,
        2,
      ),
    ),
    contentType: "application/json",
  });
  await cleanResources();
});
