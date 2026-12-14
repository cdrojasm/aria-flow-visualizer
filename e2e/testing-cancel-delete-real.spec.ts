import { expect, test, type APIRequestContext } from "@playwright/test";

// 17.19: Cancelar y Borrar son acciones distintas sobre API, worker y
// DynamoDB reales (sin mocks). Cancelar responde 202 al instante, la prueba
// pasa por "Cancelando…" y termina CANCELLED conservando sus resultados;
// Borrar solo se acepta con la prueba terminada o cancelada (409 si no) y
// también corre en segundo plano.
test.describe.configure({ mode: "serial" });
test.setTimeout(600_000);

const datasetName = process.env.E2E_TEST_RUN_DATASET ?? "Muestra_total_ARIA_JUl_head5";
let token: string;
const leftovers = new Set<string>();

async function call(request: APIRequestContext, method: string, path: string, data?: unknown) {
  return request.fetch(`/api/v0${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
}

async function api(request: APIRequestContext, method: string, path: string, data?: unknown) {
  const response = await call(request, method, path, data);
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
  return response.json();
}

async function waitOperation(request: APIRequestContext, operationId: string) {
  await expect
    .poll(async () => (await api(request, "GET", `/async-operations/${operationId}`)).status, {
      timeout: 300_000,
      intervals: [1_000, 2_000, 5_000],
    })
    .toBe("SUCCEEDED");
}

test.beforeAll(async ({ request }) => {
  test.skip(process.env.ARIA_E2E_REAL !== "1", "Requiere el stack real (nginx, API y workers).");
  // Testing lo opera el channel manager: el manager no tiene /testing en su
  // navegación y la página lo redirige a /dashboard (ROLE_NAV).
  expect(
    process.env.E2E_CHANNEL_MANAGER_EMAIL,
    "Define E2E_CHANNEL_MANAGER_EMAIL/PASSWORD (Testing lo opera el channel manager).",
  ).toBeTruthy();
  const login = await request.post("/api/v0/auth/login", {
    data: {
      email: process.env.E2E_CHANNEL_MANAGER_EMAIL,
      password: process.env.E2E_CHANNEL_MANAGER_PASSWORD,
    },
  });
  expect(login.ok(), await login.text()).toBeTruthy();
  token = (await login.json()).access_token;
  expect((await api(request, "GET", `/datasets/${datasetName}/summary`)).status).toBe("READY");
});

test.afterAll(async ({ request }) => {
  for (const id of leftovers) {
    await call(request, "POST", `/test-runs/${id}/cancel`);
    await call(request, "DELETE", "/test-runs", { test_run_ids: [id] });
  }
});

test("Cancelar una prueba en curso la detiene sin borrarla y luego Borrar la quita", async ({
  page,
  request,
}) => {
  const name = `E2E cancelar ${Date.now()}`;
  const started = await api(request, "POST", "/test-runs", {
    name,
    dataset_name: datasetName,
    sample_size: 5,
  });
  const runId: string = started.test_run_id;
  leftovers.add(runId);

  // Borrar mientras sigue en curso se rechaza: hay que cancelar primero.
  const early = await call(request, "DELETE", "/test-runs", { test_run_ids: [runId] });
  const runNow = await api(request, "GET", `/test-runs/${runId}`);
  if (["PENDING", "RUNNING"].includes(runNow.status)) expect(early.status()).toBe(409);

  await page.addInitScript((value) => localStorage.setItem("aria.auth.accessToken", value), token);
  await page.goto("/testing");
  const row = page.getByRole("row").filter({ hasText: name }).first();
  const cancelButton = row.getByRole("button", { name: `Cancelar prueba ${name}` });
  const live = ["PENDING", "RUNNING"].includes(
    (await api(request, "GET", `/test-runs/${runId}`)).status,
  );
  test.skip(!live, "La muestra terminó antes de poder cancelarla; repetir con más filas.");

  // Falla rápido (no a los 10 min) si la página no muestra la acción.
  await expect(cancelButton).toBeVisible({ timeout: 30_000 });
  await cancelButton.click();
  await expect(page.getByRole("alertdialog")).toContainText("Los casos terminados");
  await page.getByRole("button", { name: "Sí, cancelar" }).click();

  // 202 inmediato: el listado muestra "Cancelando…" o ya "Cancelada" por polling.
  await expect(row.getByText(/Cancelando…|Cancelada/)).toBeVisible({ timeout: 30_000 });
  await expect(row.getByText("Cancelada")).toBeVisible({ timeout: 300_000 });

  const cancelled = await api(request, "GET", `/test-runs/${runId}`);
  expect(cancelled.status).toBe("CANCELLED");
  // finished_at solo viaja en el listado (el detalle no lo expone).
  const listed = (await api(request, "GET", "/test-runs")) as Array<{
    id: string;
    finished_at: string | null;
  }>;
  expect(listed.find((r) => r.id === runId)?.finished_at).toBeTruthy();
  // Ningún caso queda pendiente o en curso: no hay más llamadas al LLM.
  expect(
    cancelled.cases.filter((c: { status: string }) =>
      ["PENDING", "DISPATCHED", "RUNNING"].includes(c.status),
    ),
  ).toEqual([]);

  // Cancelar de nuevo es idempotente.
  const again = await call(request, "POST", `/test-runs/${runId}/cancel`);
  expect(again.status()).toBe(202);
  expect((await again.json()).status).toBe("CANCELLED");

  // Borrar ahora sí: 202 + operación asíncrona, y la prueba desaparece.
  await row.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Borrar/ }).click();
  await expect(page.getByRole("alertdialog")).toContainText("terminadas o canceladas");
  const deleted = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v0/test-runs") && response.request().method() === "DELETE",
  );
  await page.getByRole("button", { name: "Eliminar" }).click();
  const deleteResponse = await deleted;
  expect(deleteResponse.status()).toBe(202);
  await waitOperation(request, (await deleteResponse.json()).async_operation_id);
  leftovers.delete(runId);

  expect((await call(request, "GET", `/test-runs/${runId}`)).status()).toBe(404);
  await expect(page.getByRole("row").filter({ hasText: name })).toHaveCount(0, {
    timeout: 30_000,
  });
});

test("La API de operaciones cancela y rechaza cancelar una terminada", async ({ request }) => {
  const started = await api(request, "POST", "/test-runs", {
    name: `E2E cancelar operación ${Date.now()}`,
    dataset_name: datasetName,
    sample_size: 1,
  });
  leftovers.add(started.test_run_id);
  const cancel = await call(request, "POST", `/test-runs/${started.test_run_id}/cancel`);
  if (cancel.status() === 409) return; // terminó antes: nada que cancelar
  expect(cancel.status()).toBe(202);
  const body = await cancel.json();
  if (body.async_operation_id) {
    await waitOperation(request, body.async_operation_id);
    // La operación de cancelación no se puede cancelar (409).
    const nested = await call(
      request,
      "POST",
      `/async-operations/${body.async_operation_id}/cancel`,
    );
    expect(nested.status()).toBe(409);
  }
});
