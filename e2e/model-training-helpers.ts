import { expect, type APIRequestContext, type Playwright } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

// Shared by the real model-training specs (E05 train/activate/score and the
// cancel scenario): data analyst provisioning, chunked dataset upload and
// operation polling, all through the same-origin /api proxy.

export const BASE_URL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
export const API_LOCATION = process.env.E2E_AUTH_API_URL ?? "http://localhost:8000";
export const TRAINING_DATASET =
  process.env.E2E_MODEL_DATASET_PATH ??
  "/private/tmp/aria-e04-partitions/e04_actual_sanitized_100.csv";

export type AsyncOperation = {
  id: string;
  status: string;
  error: string | null;
  operation_type?: string;
};
export type Model = {
  id: string;
  tag: string;
  status: string;
  active: boolean;
  error?: string | null;
  training_operation_id?: string | null;
  feature_transforms: { field: string; kind: string }[];
};

export async function expectJson<T>(
  response: { ok(): boolean; status(): number; text(): Promise<string> },
  label: string,
): Promise<T> {
  const body = await response.text();
  expect(response.ok(), `${label}: HTTP ${response.status()} ${body.slice(0, 500)}`).toBeTruthy();
  return JSON.parse(body) as T;
}

export async function uploadDatasetInParts(
  request: APIRequestContext,
  filename: string,
  content: Buffer,
  headers: Record<string, string>,
) {
  const started = await expectJson<{
    upload_id: string;
    part_size_bytes: number;
    total_parts: number;
  }>(
    await request.post("/api/v0/datasets/uploads", {
      headers,
      data: { filename, total_size_bytes: content.byteLength },
    }),
    "iniciar carga fragmentada de E05",
  );
  for (let part = 1; part <= started.total_parts; part += 1) {
    const start = (part - 1) * started.part_size_bytes;
    const end = Math.min(start + started.part_size_bytes, content.byteLength);
    const response = await request.put(
      `/api/v0/datasets/uploads/${encodeURIComponent(started.upload_id)}/parts/${part}`,
      {
        headers: { ...headers, "Content-Type": "application/octet-stream" },
        data: content.subarray(start, end),
      },
    );
    expect(response.status(), `subir parte E05 ${part}: ${await response.text()}`).toBe(204);
  }
  return request.post(
    `/api/v0/datasets/uploads/${encodeURIComponent(started.upload_id)}/complete`,
    { headers },
  );
}

export async function provisionDataAnalyst(playwright: Playwright) {
  const hostname = new URL(BASE_URL).hostname;
  if (hostname !== "localhost")
    throw new Error(
      "El aprovisionamiento automático de usuarios sólo se permite contra API local.",
    );
  const jwtSecret = randomBytes(48).toString("base64url");
  const bootstrapToken = randomBytes(48).toString("base64url");
  const result = spawnSync(
    "make",
    [
      "-C",
      resolve(process.cwd(), "../backend"),
      "local-auth-up",
      `LOCAL_API_PORT=${new URL(API_LOCATION).port || "8000"}`,
      `API_URL=${API_LOCATION}`,
    ],
    {
      input: `${jwtSecret}\n${bootstrapToken}\n`,
      encoding: "utf8",
      timeout: 600_000,
      maxBuffer: 10 * 1024 * 1024,
    },
  );
  if (result.error || result.status !== 0)
    throw new Error(
      `No se pudo habilitar auth local (${result.error?.code ?? result.status}): ${result.stderr.slice(-1600)}`,
    );
  const bootstrapApi = await playwright.request.newContext({ baseURL: API_LOCATION });
  const headers = { "X-Bootstrap-Token": bootstrapToken };
  await expect
    .poll(
      async () => {
        try {
          return (await bootstrapApi.get("/health")).ok();
        } catch {
          return false;
        }
      },
      { timeout: 180_000 },
    )
    .toBe(true);
  const webRefresh = spawnSync("docker", ["compose", "up", "-d", "--force-recreate", "web"], {
    encoding: "utf8",
    timeout: 120_000,
    maxBuffer: 2 * 1024 * 1024,
  });
  if (webRefresh.error || webRefresh.status !== 0) {
    throw new Error(
      `No se pudo refrescar nginx tras reconstruir la API: ${webRefresh.stderr.slice(-1200)}`,
    );
  }
  const users = await expectJson<
    Array<{ id: string; email: string; role: string; is_active: boolean }>
  >(await bootstrapApi.get("/api/v0/auth/users", { headers }), "consultar usuarios para E05");
  const email = process.env.E2E_MODEL_EMAIL ?? "e05-models-e2e@example.com";
  const existing = users.find((user) => user.email === email);
  if (existing && (existing.role !== "data_analyst" || !existing.is_active))
    throw new Error(
      `El usuario E05 debe estar activo con rol data_analyst; tiene ${existing.role}.`,
    );
  const password = `E05-${randomBytes(36).toString("base64url")}-Aa9!`;
  const response = existing
    ? await bootstrapApi.put(`/api/v0/auth/users/${encodeURIComponent(existing.id)}/password`, {
        headers,
        data: { password },
      })
    : await bootstrapApi.post("/api/v0/auth/users", {
        headers,
        data: { name: "E05 Modelos E2E", email, role: "data_analyst", password },
      });
  await expectJson(response, "aprovisionar usuario E05 data_analyst");
  return { email, password, bootstrapApi };
}

export async function waitForOperation(
  api: APIRequestContext,
  id: string,
  headers: Record<string, string>,
) {
  await expect
    .poll(
      async () => {
        const response = await api.get(`/api/v0/async-operations/${encodeURIComponent(id)}`, {
          headers,
        });
        if (!response.ok()) return `HTTP ${response.status()}`;
        const operation = (await response.json()) as AsyncOperation;
        if (operation.status === "FAILED")
          throw new Error(`Operación ${id} falló: ${operation.error ?? "sin detalle"}`);
        return operation.status;
      },
      { timeout: 720_000, intervals: [1_000, 2_000, 5_000] },
    )
    .toBe("SUCCEEDED");
}
