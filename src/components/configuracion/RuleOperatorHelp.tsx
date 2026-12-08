import { useEffect, useState } from "react";
import { CircleHelp } from "lucide-react";

import type { RuleComparison } from "@/data/configs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  RULE_OPERATORS,
  formatValueList,
  parseValueList,
  ruleOperator,
  type RuleOperator,
} from "./ruleOperators";

function OperatorDetail({ operator }: { operator: RuleOperator }) {
  return (
    <dl className="space-y-1.5 text-[12px] leading-relaxed">
      <div>
        <dt className="sr-only">Cómo funciona</dt>
        <dd className="text-text-primary">{operator.help}</dd>
      </div>
      <div>
        <dt className="inline font-medium text-text-primary">Cómo escribir el valor: </dt>
        <dd className="inline text-text-secondary">{operator.format}</dd>
      </div>
      <div>
        <dt className="inline font-medium text-text-primary">Ejemplo: </dt>
        <dd className="inline font-mono text-[11px] text-text-secondary">{operator.example}</dd>
      </div>
    </dl>
  );
}

/** "?" button beside an operator select: how the chosen operator works and how to type its values. */
export function RuleOperatorHelp({ comparison }: { comparison: RuleComparison }) {
  const operator = ruleOperator(comparison);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid={`rule-operator-help-${operator.value}`}
          aria-label={`Ayuda del operador: ${operator.label}`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <CircleHelp className="h-4 w-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(92vw,380px)] p-4"
        data-testid="rule-operator-help-content"
      >
        <h4 className="mb-2 text-[13px] font-semibold text-text-primary">“{operator.label}”</h4>
        <OperatorDetail operator={operator} />
      </PopoverContent>
    </Popover>
  );
}

/** Collapsible reference of every operator, for the top of an editor. */
export function RuleOperatorGuide() {
  return (
    <details
      data-testid="rule-operator-guide"
      className="group rounded-lg border border-border bg-surface/40 px-4 py-2.5"
    >
      <summary className="cursor-pointer select-none text-[12px] font-medium text-primary">
        ¿Cómo funcionan los operadores y cómo se escriben sus valores?
      </summary>
      <ul className="mt-3 divide-y divide-border">
        {RULE_OPERATORS.map((operator) => (
          <li
            key={operator.value}
            className="py-2.5"
            data-testid={`rule-operator-guide-${operator.value}`}
          >
            <p className="mb-1 text-[12px] font-semibold text-text-primary">{operator.label}</p>
            <OperatorDetail operator={operator} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** One text box for "está en categoría": comma-separated values, stored as a list. */
export function ValueListInput({
  values,
  onChange,
  disabled,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => formatValueList(values));
  // Follow external changes (another operator, a restored draft) without
  // fighting the user's own typing (trailing commas and spaces).
  useEffect(() => {
    setText((current) =>
      formatValueList(parseValueList(current)) === formatValueList(values)
        ? current
        : formatValueList(values),
    );
  }, [values]);
  return (
    <input
      value={text}
      disabled={disabled}
      aria-label="Valores separados por comas"
      placeholder="valor1, valor2, valor3"
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseValueList(event.target.value));
      }}
      className="min-w-0 flex-1 h-8 rounded-md border border-border bg-background px-2 text-[12px] focus:outline-none focus:border-primary"
    />
  );
}
