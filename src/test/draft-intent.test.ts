import { describe, expect, it } from "vitest";
import {
  asksForNewDraft,
  inferDraftKind,
  relevantDraftKinds,
} from "@/components/agent/draft-intent";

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

describe("relevantDraftKinds", () => {
  it("offers only what the turn is about", () => {
    expect([...relevantDraftKinds("quiero un modus operandi")]).toEqual(["modus_operandi"]);
    expect([...relevantDraftKinds("¿y ahora qué?", "Puedo preparar el modus operandi.")]).toEqual([
      "modus_operandi",
    ]);
    expect([...relevantDraftKinds("hola", "Hola, ¿en qué te ayudo?")]).toEqual([]);
  });

  it("keeps the kinds whose request does not use the creation wording", () => {
    expect(relevantDraftKinds("Agrega la cédula 1 a la watchlist X")).toContain(
      "watchlist_element",
    );
    expect(relevantDraftKinds("Agrega al esquema de alertas un campo nuevo")).toContain(
      "alert_schema_field",
    );
    expect(relevantDraftKinds("Ajusta el porcentaje de tráfico del agente")).toContain(
      "configuration",
    );
  });

  it("does not treat a follow-up about the open draft as a new one", () => {
    expect(asksForNewDraft("necesito configurar el fallback del modus")).toBe(false);
    expect(asksForNewDraft("crea otro modus operandi")).toBe(true);
  });
});
