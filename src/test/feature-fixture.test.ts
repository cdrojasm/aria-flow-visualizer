import { describe, expect, it } from "vitest";
import { fixtureFor } from "@/components/modelos/FeatureRecipeWorkspace";

describe("fixtureFor", () => {
  it("builds nested rows when a parent field also appears as a leaf", () => {
    const [row] = fixtureFor(["alertas_json", "alertas_json.total_alertas", "amount"]);
    expect(row.alertas_json).toEqual({ total_alertas: "Ejemplo alertas_json.total_alertas" });
    expect(row.amount).toBe("Ejemplo amount");
  });

  it("does not crash when the child path is listed before its parent", () => {
    const [row] = fixtureFor(["a.b", "a"]);
    expect(row.a).toEqual({ b: "Ejemplo a.b" });
  });
});
