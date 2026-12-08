import type { RuleComparison } from "@/data/configs";

/* Single catalog of the rule operators shared by Determinístico and
   Rúbricas (RuleConditionEditor). Mirrors the backend evaluator
   (backend src/domain/alerts/rule_conditions.py): keep the help text in
   step with how each operator really compares. */

export type RuleOperatorInput = "single" | "range" | "list";

export type RuleOperator = {
  value: RuleComparison;
  label: string;
  /** How the values are typed: one value, a Desde/Hasta pair or a comma-separated list. */
  input: RuleOperatorInput;
  /** What the operator checks, in plain Spanish. */
  help: string;
  /** How to write the value(s). */
  format: string;
  example: string;
};

export const RULE_OPERATORS: RuleOperator[] = [
  {
    value: "gt",
    label: "es mayor que",
    input: "single",
    help: "Se cumple cuando el valor numérico de la variable es estrictamente mayor que el indicado.",
    format: "Un número. Usa punto como separador decimal y sin separador de miles.",
    example: "monto es mayor que 1500000",
  },
  {
    value: "gte",
    label: "es mayor o igual que",
    input: "single",
    help: "Se cumple cuando el valor numérico de la variable es mayor o igual que el indicado.",
    format: "Un número. Usa punto como separador decimal y sin separador de miles.",
    example: "edad_cuenta_dias es mayor o igual que 30",
  },
  {
    value: "lt",
    label: "es menor que",
    input: "single",
    help: "Se cumple cuando el valor numérico de la variable es estrictamente menor que el indicado.",
    format: "Un número. Usa punto como separador decimal y sin separador de miles.",
    example: "score_modelo es menor que 0.2",
  },
  {
    value: "lte",
    label: "es menor o igual que",
    input: "single",
    help: "Se cumple cuando el valor numérico de la variable es menor o igual que el indicado.",
    format: "Un número. Usa punto como separador decimal y sin separador de miles.",
    example: "intentos_fallidos es menor o igual que 3",
  },
  {
    value: "eq",
    label: "es igual a",
    input: "single",
    help: "Compara como texto exacto: se cumple si el valor de la variable es idéntico al escrito (distingue mayúsculas, espacios y acentos).",
    format:
      "Un texto o número tal como llega en la alerta. Para valores lógicos escribe true o false.",
    example: "es_cliente_vip es igual a true",
  },
  {
    value: "neq",
    label: "es distinto de",
    input: "single",
    help: "Compara como texto exacto: se cumple si el valor de la variable es diferente al escrito. Si la variable no viene en la alerta también se cumple.",
    format: "Un texto o número tal como llega en la alerta.",
    example: "canal es distinto de APP",
  },
  {
    value: "between",
    label: "está entre",
    input: "range",
    help: "Se cumple cuando el valor numérico está dentro del rango, incluidos ambos extremos.",
    format:
      "Dos números: Desde (mínimo) y Hasta (máximo). Si alguno no es numérico la condición no se cumple.",
    example: "monto está entre 100000 y 500000",
  },
  {
    value: "in",
    label: "está en categoría",
    input: "list",
    help: "Se cumple cuando el valor de la variable es exactamente igual a alguno de los valores de la lista (comparación de texto exacta).",
    format:
      "Una lista de valores separados por comas. Los espacios alrededor de cada coma se ignoran.",
    example: "tipo_evento está en categoría COMPRA, RETIRO, TRANSFERENCIA",
  },
];

export function ruleOperator(value: RuleComparison): RuleOperator {
  return RULE_OPERATORS.find((item) => item.value === value) ?? RULE_OPERATORS[0];
}

/** How many value slots a fresh condition with this operator starts with. */
export function initialValueCount(value: RuleComparison): number {
  return ruleOperator(value).input === "range" ? 2 : 1;
}

/** A comma-separated list as typed by the user -> the stored values (blank entries dropped). */
export function parseValueList(text: string): string[] {
  return text
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

/** Stored values -> the text shown in the list input. */
export function formatValueList(values: string[]): string {
  return values.join(", ");
}
