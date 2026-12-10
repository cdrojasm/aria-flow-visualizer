import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SegmentDeterministicSection } from "@/components/configuracion/SegmentDeterministicSection";
import {
  RULE_OPERATORS,
  formatValueList,
  parseValueList,
} from "@/components/configuracion/ruleOperators";
import {
  defaultSegmentAgent,
  defaultSettings,
  type DeterministicConfig,
  type RuleComparison,
} from "@/data/configs";
import {
  settingsFromConfigurationDetail,
  toCreateConfigurationRequest,
} from "@/lib/api/configurationMapping";

vi.mock("@/hooks/useVariableCatalog", () => ({
  useVariableCatalog: () => ({ variables: ["tipo_evento", "monto"] }),
}));

const ALL_COMPARISONS: RuleComparison[] = ["gt", "gte", "lt", "lte", "eq", "neq", "between", "in"];

function Harness({ initial }: { initial: DeterministicConfig }) {
  const [value, setValue] = useState(initial);
  return (
    <QueryClientProvider client={new QueryClient()}>
      <SegmentDeterministicSection value={value} onChange={setValue} />
      <output data-testid="state">{JSON.stringify(value.rules)}</output>
    </QueryClientProvider>
  );
}

const rules = () => JSON.parse(screen.getByTestId("state").textContent ?? "[]");

function config(comparison: RuleComparison = "gt"): DeterministicConfig {
  return {
    ...defaultSegmentAgent().deterministic,
    rules: [
      {
        id: "r1",
        variable: "tipo_evento",
        comparison,
        values: [""],
        score: 0,
        resolution: { resolutionTag: "block_soft", resolutionMethodId: null },
      },
    ],
  };
}

describe("catálogo de operadores", () => {
  it("documenta cada operador que entiende el backend", () => {
    expect(RULE_OPERATORS.map((operator) => operator.value).sort()).toEqual(
      [...ALL_COMPARISONS].sort(),
    );
    for (const operator of RULE_OPERATORS) {
      expect(operator.help.length).toBeGreaterThan(20);
      expect(operator.format.length).toBeGreaterThan(10);
      expect(operator.example).toContain(operator.label);
    }
  });

  it("convierte la lista separada por comas en valores", () => {
    expect(parseValueList(" COMPRA,RETIRO , ,TRANSFERENCIA ")).toEqual([
      "COMPRA",
      "RETIRO",
      "TRANSFERENCIA",
    ]);
    expect(formatValueList(["COMPRA", "RETIRO"])).toBe("COMPRA, RETIRO");
  });
});

describe("decisiones determinísticas", () => {
  it("muestra la ayuda del operador elegido y la guía completa", async () => {
    const user = userEvent.setup();
    render(<Harness initial={config("in")} />);
    await user.click(screen.getByRole("button", { name: "Ayuda del operador: está en categoría" }));
    const help = await screen.findByTestId("rule-operator-help-content");
    expect(help).toHaveTextContent("separados por comas");

    const guide = screen.getByTestId("rule-operator-guide");
    await user.click(within(guide).getByText(/Cómo funcionan los operadores/));
    expect(within(guide).getByTestId("rule-operator-guide-between")).toHaveTextContent(
      "Desde (mínimo) y Hasta (máximo)",
    );
  });

  it("guarda 'está en categoría' como lista de valores", async () => {
    const user = userEvent.setup();
    render(<Harness initial={config("in")} />);
    await user.type(
      screen.getByRole("textbox", { name: "Valores separados por comas" }),
      "COMPRA, RETIRO",
    );
    expect(rules()[0].values).toEqual(["COMPRA", "RETIRO"]);
    expect(screen.getByRole("textbox", { name: "Valores separados por comas" })).toHaveValue(
      "COMPRA, RETIRO",
    );
  });
});

describe("camino de resolución único", () => {
  it("viaja a la API como resolution_tag + resolution_method_id y vuelve igual", () => {
    const settings = defaultSettings();
    const code = Object.keys(settings.segments)[0];
    settings.segments[code].agent.deterministic = {
      ...config(),
      rules: [
        {
          ...config().rules[0],
          resolution: { resolutionTag: "block_hard", resolutionMethodId: "m-1" },
        },
      ],
    };

    const request = toCreateConfigurationRequest(settings, {
      name: "n",
      description: "d",
      configurationId: null,
    });
    const sent = request.segments[code].agent.deterministic.rules[0];

    expect(sent).toMatchObject({ resolution_tag: "block_hard", resolution_method_id: "m-1" });
    expect(sent).not.toHaveProperty("aria_action");
  });
});
