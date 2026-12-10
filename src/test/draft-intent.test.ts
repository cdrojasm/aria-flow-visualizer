import { describe, expect, it } from "vitest";
import { inferDraftKind } from "@/components/agent/draft-intent";

describe("inferDraftKind", () => {
  it("creates the draft the user asked for", () => {
    expect(inferDraftKind("Crea un modus operandi a partir de este reporte")).toBe(
      "modus_operandi",
    );
    expect(inferDraftKind("Necesito una taxonomía nueva para vishing")).toBe("taxonomy");
    expect(inferDraftKind("Genera un caso similar de suplantación")).toBe("similar_case");
    expect(inferDraftKind("Agrega una bandera roja por dispositivo nuevo")).toBe("flag");
    expect(inferDraftKind("Crea una lista blanca de beneficiarios")).toBe("watchlist");
  });
  it("prefers the specific kind over the generic one", () => {
    expect(inferDraftKind("Crea un modus operandi para el canal digital")).toBe("modus_operandi");
  });
  it("never drafts from a question or plain chat", () => {
    expect(inferDraftKind("¿Qué es un modus operandi?")).toBeNull();
    expect(inferDraftKind("Hola, ¿qué puedes hacer?")).toBeNull();
    expect(inferDraftKind("Crea algo bonito")).toBeNull();
  });
});
