import { afterEach, describe, expect, it, vi } from "vitest";

import { apiErrorMessage } from "@/lib/api/client";
import { trainModel } from "@/lib/api/models.functions";

afterEach(() => vi.unstubAllGlobals());

describe("trainModel", () => {
  it("surfaces the Spanish detail of a 409 conflict", async () => {
    const detail =
      "Este modelo ya está en entrenamiento o ya fue entrenado; espera a que termine o crea un nuevo modelo";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail }), { status: 409 })),
    );

    const error = await trainModel({ data: { id: "m1" } }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(apiErrorMessage(error)).toBe(detail);
  });
});
