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
        decision: "risk_suspected",
        ariaAction: "soft_block",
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

  it("rotula la acción como ARIAAction y la guarda como ariaAction", async () => {
    const user = userEvent.setup();
    render(<Harness initial={config()} />);
    const field = screen.getByTestId("deterministic-aria-action");
    expect(field).toHaveTextContent("ARIAAction");
    expect(screen.queryByText(/ARIC:/)).not.toBeInTheDocument();
    await user.selectOptions(within(field).getByRole("combobox"), "hard_block");
    expect(rules()[0]).toMatchObject({ ariaAction: "hard_block" });
    expect(rules()[0]).not.toHaveProperty("aricAction");
  });
});

describe("compatibilidad aric_action -> aria_action", () => {
  it("lee el nombre antiguo y escribe solo el nuevo", () => {
    // A saved version as the API returned it before 16.12 (aric_action).
    const base = defaultSettings();
    const code = Object.keys(base.segments)[0];
    base.segments[code].agent.deterministic = config("eq");
    const opts = { name: "c", description: "", configurationId: "c" };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const legacy = toCreateConfigurationRequest(base, opts) as any;
    const legacyRule = legacy.segments[code].agent.deterministic.rules[0];
    legacyRule.aric_action = "hard_block";
    delete legacyRule.aria_action;

    const settings = settingsFromConfigurationDetail({
      ...legacy,
      version: 1,
      active: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    const rule = settings.segments[code].agent.deterministic.rules[0];
    expect(rule.ariaAction).toBe("hard_block");
    expect(rule).not.toHaveProperty("aric_action");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sent = (toCreateConfigurationRequest(settings, opts) as any).segments[code].agent
      .deterministic.rules[0];
    expect(sent.aria_action).toBe("hard_block");
    expect(sent).not.toHaveProperty("aric_action");
  });
});
