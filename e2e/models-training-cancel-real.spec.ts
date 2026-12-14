import { expect, test, type APIRequestContext } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";

import {
  BASE_URL,
  TRAINING_DATASET,
  expectJson,
  provisionDataAnalyst,
  uploadDatasetInParts,
  waitForOperation as waitForOperationWith,
  type AsyncOperation,
  type Model,
} from "./model-training-helpers";

// E06: cancel a model training from the UI. The training worker is paused so
// the run stays open for as long as the scenario needs; without that, a small
// dataset trains in ~10 s and the Cancelar button would race the worker.

test.describe.configure({ mode: "serial" });
test.setTimeout(300_000);

const WORKER = process.env.E2E_TRAINING_WORKER_CONTAINER ?? "aria-worker-training";

let api: APIRequestContext | undefined;
let bootstrapApi: APIRequestContext | undefined;
let accessToken: string | undefined;
let datasetName: string | undefined;
let modelId: string | undefined;
let workerPaused = false;

const authHeaders = () => ({ Authorization: `Bearer ${accessToken}` });
const waitForOperation = (id: string) => waitForOperationWith(api!, id, authHeaders());

function docker(action: "pause" | "unpause") {
  const result = spawnSync("docker", [action, WORKER], { encoding: "utf8", timeout: 60_000 });
  if (result.error || result.status !== 0) {
    throw new Error(
      `docker ${action} ${WORKER} falló: ${result.error?.message ?? result.stderr.slice(-400)}`,
    );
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
  const login = await expectJson<{ access_token: string }>(
    await api.post("/api/v0/auth/login", { data: { email, password } }),
    "login real para E06",
  );
  accessToken = login.access_token;
});

test.afterAll(async () => {
  try {
    // A paused worker would freeze every later training run: always release it.
    if (workerPaused) docker("unpause");
    if (api && accessToken) {
      if (modelId) {
        await api.delete(`/api/v0/models/${encodeURIComponent(modelId)}`, {
          headers: authHeaders(),
        });
      }
      if (datasetName) {
        const response = await api.delete(`/api/v0/datasets/${encodeURIComponent(datasetName)}`, {
          headers: authHeaders(),
        });
        if (response.ok()) {
          const deletion = (await response.json()) as { async_operation_id: string | null };
          if (deletion.async_operation_id) await waitForOperation(deletion.async_operation_id);
        }
      }
    }
  } finally {
    await bootstrapApi?.dispose();
    await api?.dispose();
  }
});

test("E06 API/UI real: un entrenamiento en curso se ve en Operaciones y se cancela desde la UI", async ({
  page,
}) => {
  page.setDefaultTimeout(20_000);
  page.setDefaultNavigationTimeout(30_000);
  expect(accessToken).toBeTruthy();

  const source = await readFile(TRAINING_DATASET);
  const filename = `e06_cancel_${Date.now()}_${randomBytes(3).toString("hex")}.csv`;
  datasetName = filename.replace(/\.csv$/i, "");
  const upload = await expectJson<{ name: string; async_operation_id: string | null }>(
    await uploadDatasetInParts(api!, filename, source, authHeaders()),
    "subir dataset de E06",
  );
  if (upload.async_operation_id) await waitForOperation(upload.async_operation_id);

  const tag = `e06-cancel-${Date.now()}`;
  const created = await expectJson<Model>(
    await api!.post("/api/v0/models", {
      headers: authHeaders(),
      data: {
        tag,
        description: "E06 E2E cancelar entrenamiento",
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
    "crear modelo de E06",
  );
  modelId = created.id;
  expect(created.status).toBe("DRAFT");

  // The run must stay open: nothing consumes the training queue from here on.
  docker("pause");
  workerPaused = true;

  await page.addInitScript(
    (token: string) => localStorage.setItem("aria.auth.accessToken", token),
    accessToken!,
  );
  await page.goto("/modelos");
  const modelRow = page.getByRole("row").filter({ hasText: tag });
  await expect(modelRow).toBeVisible();
  await modelRow.getByRole("button", { name: "Entrenar" }).click();
  await expect(modelRow.getByText("Entrenando", { exact: true })).toBeVisible();

  // The run is listed under "En curso" (the tab counts it) with its own cancel.
  const operationsTab = page.getByRole("button", { name: /^Operaciones \(1\)$/ });
  await expect(operationsTab).toBeVisible();
  await operationsTab.click();
  const inProgress = page.getByRole("region", { name: "Entrenamientos en curso" });
  await expect(inProgress.getByRole("button", { name: "Cancelar" })).toBeVisible();
  const modelNow = await expectJson<Model>(
    await api!.get(`/api/v0/models/${encodeURIComponent(modelId)}`, { headers: authHeaders() }),
    "leer el modelo en entrenamiento",
  );
  expect(modelNow.status).toBe("TRAINING");
  const operationId = modelNow.training_operation_id!;
  expect(operationId).toBeTruthy();
  await expect(inProgress).toContainText(operationId);

  // Cancelling asks for confirmation; "Volver" leaves the run untouched.
  await inProgress.getByRole("button", { name: "Cancelar" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Cancelar entrenamiento");
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(inProgress).toContainText(operationId);

  await inProgress.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sí, cancelar" }).click();

  // It leaves "En curso" and shows as Cancelado, not as completed or failed.
  await expect(page.getByText("No hay entrenamientos en curso.")).toBeVisible();
  const recent = page.getByRole("region", { name: "Últimos entrenamientos" });
  await expect(recent).toContainText(operationId);
  // Other cancelled runs may share the list: the nearest ancestor of this
  // operation's id that also holds a "Cancelado" badge is its own row.
  await expect(
    recent.getByText(operationId).locator("xpath=ancestor::*[contains(., 'Cancelado')][1]"),
  ).toBeVisible();
  const summary = page.getByRole("region", { name: "Resumen de entrenamientos" });
  await expect(summary.getByText("En cola").locator("..")).toContainText("0");

  // The API agrees: operation CANCELLED, model closed in a final state.
  const operation = await expectJson<AsyncOperation>(
    await api!.get(`/api/v0/async-operations/${encodeURIComponent(operationId)}`, {
      headers: authHeaders(),
    }),
    "leer la operación cancelada",
  );
  expect(operation.status).toBe("CANCELLED");
  await expect
    .poll(
      async () =>
        (
          (await (
            await api!.get(`/api/v0/models/${encodeURIComponent(modelId!)}`, {
              headers: authHeaders(),
            })
          ).json()) as Model
        ).status,
    )
    .toBe("FAILED");

  // The worker comes back and must not resurrect the cancelled run.
  docker("unpause");
  workerPaused = false;
  await page.waitForTimeout(8_000);
  const after = await expectJson<AsyncOperation>(
    await api!.get(`/api/v0/async-operations/${encodeURIComponent(operationId)}`, {
      headers: authHeaders(),
    }),
    "releer la operación tras reanudar el worker",
  );
  expect(after.status).toBe("CANCELLED");
});
