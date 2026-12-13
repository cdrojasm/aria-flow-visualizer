import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_TOKEN_KEY } from "@/lib/api/client";
import { downloadDatasetTemplate } from "@/lib/api/datasets.functions";

describe("downloadDatasetTemplate", () => {
  let requested: { url: string; headers: Record<string, string> } | null = null;

  beforeEach(() => {
    requested = null;
    localStorage.setItem(ACCESS_TOKEN_KEY, "token-de-prueba");
    vi.stubGlobal(
      "fetch",
      async (url: string, init?: { headers?: Record<string, string> }) => {
        requested = { url, headers: init?.headers ?? {} };
        return new Response("a,b\n", {
          status: 200,
          headers: { "Content-Disposition": 'attachment; filename="ventas_template.csv"' },
        });
      },
    );
    URL.createObjectURL = () => "blob:test";
    URL.revokeObjectURL = () => undefined;
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("sends the session token: the datasets API rejects anonymous callers", async () => {
    await downloadDatasetTemplate("ventas");

    expect(requested?.url).toContain("/api/v0/datasets/ventas/template");
    expect(requested?.headers).toMatchObject({ Authorization: "Bearer token-de-prueba" });
  });
});
