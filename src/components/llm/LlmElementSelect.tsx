import { useQuery } from "@tanstack/react-query";
import { Cpu } from "lucide-react";

import { getLlmCatalog } from "@/lib/api/llmCatalog.functions";
import { LLM_ELEMENT_LABELS, llmElementLabel } from "./llmElements";

/* Model picker for ONE LLM element, placed next to the settings it affects
   (a pipeline stage, the evaluation judge, the assistant...). Empty = inherit:
   the label says what would be used instead (the version's choice or the
   element's default deployment). Stored value: the catalog *name*. */
export function LlmElementSelect({
  element,
  value,
  onChange,
  inherited,
  scope,
  disabled = false,
  compact = false,
  inline = false,
  idSuffix = "",
}: {
  element: string;
  value: string | null | undefined;
  onChange: (next: string | null) => void;
  /** Catalog name used when this one is empty (e.g. the version's choice). */
  inherited?: string | null;
  /** Who this choice applies to, shown under the label. */
  scope: string;
  disabled?: boolean;
  /** Inline control for a section header: no card, label and select side by side. */
  compact?: boolean;
  /** Toolbar-sized control to sit beside another control (e.g. a prompt mode toggle). */
  inline?: boolean;
  /** Keeps ids/test ids unique when the same element is rendered more than once. */
  idSuffix?: string;
}) {
  const catalogQuery = useQuery({ queryKey: ["llmCatalog"], queryFn: getLlmCatalog });
  const id = `llm-${element}${idSuffix}`;
  const testId = `llm-select-${element}${idSuffix}`;
  if (catalogQuery.isLoading) {
    return <p className="text-[12px] text-text-secondary">Cargando catálogo de modelos…</p>;
  }
  if (catalogQuery.isError || !catalogQuery.data) {
    return <p className="text-[12px] text-danger">No se pudo cargar el catálogo de modelos LLM.</p>;
  }
  const { entries, elements } = catalogQuery.data;
  const info = elements.find((item) => item.element === element);
  const chosen = value ?? "";
  const names = new Set(entries.map((entry) => entry.name));
  const deploymentOf = (name: string | null | undefined) =>
    entries.find((entry) => entry.name === name)?.deployment;
  const inheritLabel = inherited
    ? `Heredar de la versión: ${inherited} (${deploymentOf(inherited) ?? "fuera del catálogo"})`
    : `Por defecto${info?.default_deployment ? ` (${info.default_deployment})` : ""}`;

  if (inline) {
    return (
      <div
        data-testid={`llm-element-${element}${idSuffix}`}
        title={scope}
        className="flex h-[38px] min-w-0 items-center gap-2 rounded-lg border border-border bg-surface px-2.5"
      >
        <Cpu className="h-3.5 w-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
        <label
          htmlFor={id}
          className="whitespace-nowrap text-[12px] font-medium text-text-secondary"
        >
          Modelo · {llmElementLabel(element)}
        </label>
        {entries.length === 0 ? (
          <span className="truncate text-[12px] text-text-secondary">
            Por defecto{info?.default_deployment ? ` (${info.default_deployment})` : ""}
          </span>
        ) : (
          <select
            id={id}
            data-testid={testId}
            disabled={disabled}
            value={chosen}
            onChange={(e) => onChange(e.target.value || null)}
            className="h-7 min-w-0 max-w-[280px] rounded-md border border-border bg-background px-2 text-[12px] text-text-primary focus:border-primary focus:outline-none disabled:opacity-50"
          >
            <option value="">{inheritLabel}</option>
            {chosen && !names.has(chosen) && (
              <option value={chosen}>{chosen} (fuera del catálogo)</option>
            )}
            {entries.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {entry.name} ({entry.deployment})
              </option>
            ))}
          </select>
        )}
      </div>
    );
  }

  if (compact) {
    return (
      <div data-testid={`llm-element-${element}`} className="space-y-0.5">
        <div className="flex items-center gap-2">
          <label
            htmlFor={id}
            title={scope}
            className="flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-text-secondary"
          >
            <Cpu className="h-3.5 w-3.5" />
            Modelo · {llmElementLabel(element)}
          </label>
          {entries.length === 0 ? (
            <span className="text-[11px] text-text-secondary">Modelo por defecto</span>
          ) : (
            <select
              id={id}
              data-testid={testId}
              title={scope}
              disabled={disabled}
              value={chosen}
              onChange={(e) => onChange(e.target.value || null)}
              className="h-[30px] w-[230px] max-w-full rounded-md border border-border bg-background px-2 text-[11px] focus:border-primary focus:outline-none"
            >
              <option value="">{inheritLabel}</option>
              {chosen && !names.has(chosen) && (
                <option value={chosen}>{chosen} (fuera del catálogo)</option>
              )}
              {entries.map((entry) => (
                <option key={entry.name} value={entry.name}>
                  {entry.name} ({entry.deployment})
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="text-right text-[10px] text-text-secondary">{scope}</p>
      </div>
    );
  }

  return (
    <div
      data-testid={`llm-element-${element}`}
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5"
    >
      <div className="flex min-w-0 items-start gap-2">
        <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-text-secondary" />
        <div className="min-w-0">
          <label htmlFor={id} className="text-[13px] font-medium text-text-primary">
            Modelo de lenguaje · {llmElementLabel(element)}
          </label>
          <p className="text-[11px] text-text-secondary">
            {scope}
            {LLM_ELEMENT_LABELS[element]?.hint ? ` · ${LLM_ELEMENT_LABELS[element].hint}` : ""}
          </p>
        </div>
      </div>
      {entries.length === 0 ? (
        <p className="text-[12px] text-text-secondary">
          Sin catálogo de modelos (LLM_CATALOG): usa su modelo por defecto.
        </p>
      ) : (
        <select
          id={id}
          data-testid={testId}
          disabled={disabled}
          value={chosen}
          onChange={(e) => onChange(e.target.value || null)}
          className="h-9 w-[300px] max-w-full shrink-0 rounded-md border border-border bg-background px-2 text-[13px] focus:border-primary focus:outline-none"
        >
          <option value="">{inheritLabel}</option>
          {chosen && !names.has(chosen) && (
            <option value={chosen}>{chosen} (fuera del catálogo)</option>
          )}
          {entries.map((entry) => (
            <option key={entry.name} value={entry.name}>
              {entry.name} ({entry.deployment})
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
