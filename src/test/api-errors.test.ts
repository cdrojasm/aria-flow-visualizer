import { describe, expect, it } from "vitest";

import { ApiError, apiErrorCode, apiErrorMessage, apiErrorStatus } from "@/lib/api/errors";
import { hasFinishedTestFor } from "@/lib/deployGate";
import type { TestRunResponse } from "@/lib/api/testing.functions";

const body = (value: unknown) => JSON.stringify(value);

describe("ApiError", () => {
  it("keeps the legacy message shape for existing parsers", () => {
    const error = new ApiError("/api/v0/x", 409, body({ detail: "Choque.", code: "conflict" }));

    expect(error.message).toBe('/api/v0/x -> 409: {"detail":"Choque.","code":"conflict"}');
    expect(error.message.includes("409")).toBe(true);
    expect(apiErrorStatus(error)).toBe(409);
    expect(apiErrorCode(error)).toBe("conflict");
  });

  it("reads a legacy detail.code when there is no top-level code", () => {
    const error = new ApiError(
      "/x",
      503,
      body({ detail: { code: "DRAFT_GENERATION_UNAVAILABLE" } }),
    );

    expect(error.code).toBe("DRAFT_GENERATION_UNAVAILABLE");
    expect(apiErrorMessage(error)).toMatch(/asistente no pudo generar el borrador/);
  });
});

describe("apiErrorMessage", () => {
  it("uses the catalog for specific codes, with params", () => {
    const error = new ApiError(
      "/x",
      502,
      body({
        detail: "texto del backend",
        code: "ai_provider.model_not_found",
        params: { kind: "embedding" },
      }),
    );

    expect(apiErrorMessage(error)).toBe(
      "El modelo de embeddings configurado no existe o no está disponible. Pide al administrador que revise el nombre del despliegue.",
    );
  });

  it("names the version for an untested deploy", () => {
    const error = new ApiError(
      "/x",
      409,
      body({
        detail: "x",
        code: "configuration.not_tested",
        params: { configuration_id: "cfg", version: 3 },
      }),
    );

    expect(apiErrorMessage(error)).toMatch(/^La versión v3 no tiene un test terminado/);
  });

  it("prefers the backend detail over generic category copy", () => {
    const error = new ApiError(
      "/x",
      409,
      body({ detail: "Ya existe un segmento con ese nombre.", code: "conflict" }),
    );

    expect(apiErrorMessage(error)).toBe("Ya existe un segmento con ese nombre.");
  });

  it("falls back to status copy when detail is not presentable", () => {
    expect(apiErrorMessage(new ApiError("/x", 502, "<html>Bad Gateway</html>"))).toBe(
      "Un servicio externo no respondió correctamente. Inténtalo de nuevo.",
    );
    expect(
      apiErrorMessage(
        new ApiError("/x", 500, body({ detail: "Traceback (most recent call last)" })),
      ),
    ).toMatch(/error inesperado/);
    expect(apiErrorMessage(new ApiError("/x", 418, ""), "Plan B")).toBe("Plan B");
  });

  it("always asks to log in again on 401", () => {
    const error = new ApiError(
      "/x",
      401,
      body({ detail: "Not authenticated", code: "unauthorized" }),
    );

    expect(apiErrorMessage(error)).toBe("Tu sesión terminó. Vuelve a iniciar sesión.");
  });

  it("shows the Spanish summary of request validation errors", () => {
    const error = new ApiError(
      "/x",
      422,
      body({
        detail: "Revisa los datos enviados: «name» es obligatorio.",
        code: "request_validation",
        errors: [{ field: "name", message: "es obligatorio", type: "missing" }],
      }),
    );

    expect(apiErrorMessage(error)).toBe("Revisa los datos enviados: «name» es obligatorio.");
  });

  it("handles non-API errors", () => {
    expect(apiErrorMessage(new TypeError("Failed to fetch"))).toMatch(/No hay conexión/);
    expect(apiErrorMessage(new Error("Selecciona un dataset."))).toBe("Selecciona un dataset.");
    expect(apiErrorMessage(new Error("/x -> 500: boom"), "Fallback")).toBe("Fallback");
    expect(apiErrorMessage(undefined, "Fallback")).toBe("Fallback");
  });
});

describe("hasFinishedTestFor", () => {
  const run = (
    status: string,
    ref: { configuration_id: string; version: number } | null,
    total = 3,
  ) =>
    ({
      status: status as TestRunResponse["status"],
      total,
      config: { configuration_ref: ref },
    }) as Pick<TestRunResponse, "status" | "total" | "config">;

  it("accepts SUCCEEDED or COMPLETED runs of the exact version", () => {
    const ref = { configuration_id: "cfg", version: 2 };
    expect(hasFinishedTestFor([run("SUCCEEDED", ref)], "cfg", 2)).toBe(true);
    expect(hasFinishedTestFor([run("COMPLETED", ref)], "cfg", 2)).toBe(true);
  });

  it("rejects unfinished runs, other versions and unpinned runs", () => {
    const ref = { configuration_id: "cfg", version: 2 };
    for (const status of ["CANCELLED", "FAILED", "RUNNING", "PENDING"]) {
      expect(hasFinishedTestFor([run(status, ref)], "cfg", 2)).toBe(false);
    }
    expect(
      hasFinishedTestFor(
        [run("SUCCEEDED", { configuration_id: "cfg", version: 1 }), run("SUCCEEDED", null)],
        "cfg",
        2,
      ),
    ).toBe(false);
    expect(hasFinishedTestFor([run("SUCCEEDED", ref, 0)], "cfg", 2)).toBe(false);
    expect(hasFinishedTestFor(undefined, "cfg", 2)).toBe(false);
  });
});
