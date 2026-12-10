import { describe, expect, it } from "vitest";
import { friendlyFeatureError } from "@/components/modelos/FeatureRecipeWorkspace";

describe("ayuda de ingeniería de variables", () => {
  it("indica cómo corregir un divisor que toma el valor cero", () => {
    const guidance = friendlyFeatureError("Division by zero");
    expect(guidance.title).toBe("La operación no puede dividir por cero");
    expect(guidance.action).toContain("Revisa el divisor en el paso");
    expect(guidance.action).toContain("distintos de cero en la muestra");
  });
});
