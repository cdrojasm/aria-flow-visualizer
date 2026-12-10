import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";

import { LlmElementSelect } from "@/components/llm/LlmElementSelect";
import { FeatureRecipeWorkspace } from "@/components/modelos/FeatureRecipeWorkspace";
import {
  PROFILING_STRATEGY_KEYS,
  PROFILING_STRATEGY_LABELS,
  type ProfilingConfig,
  type ProfilingPromptMode,
  type ProfilingStrategy,
  type ProfilingStrategyKey,
} from "@/data/configs";
import type { Rubric } from "@/data/configs";
import { getActiveAlertSchema } from "@/lib/api/alertSchema.functions";
import { useVariableCatalog } from "@/hooks/useVariableCatalog";
import { SegmentRubricsSection } from "./SegmentRubricsSection";
import { MagicPromptButton } from "./shared/MagicPromptButton";
import { Field, VariablePicker } from "./shared/FormControls";
import { spliceToken, variablesInPrompt } from "./shared/promptTokens";

const MAIN_PROMPT_MODE_OPTIONS: { key: ProfilingPromptMode; label: string }[] = [
  { key: "fstring", label: "F-string (sin LLM)" },
  { key: "llm", label: "Prompt (LLM)" },
];

/* ─── Profiling chain ───────────────────────────────────── */

/** The segment's profiling model (llm_selection.profiling): one choice shared
    by every strategy whose prompt goes to an LLM. */
export type ProfilingModelChoice = {
  value: string | null | undefined;
  inherited?: string | null;
  scope: string;
  onChange: (next: string | null) => void;
};

export function SegmentProfilingSection({
  value,
  onChange,
  extraVariables,
  rubrics,
  onRubricsChange,
  rubricVariables,
  disabled,
  model,
}: {
  value: ProfilingConfig;
  onChange: (value: ProfilingConfig) => void;
  // Enrichment variables (from this segment's field categorizations) -
  // computed once by SegmentAgentSection and handed down, same list every
  // other agent-tab prompt gets.
  extraVariables: string[];
  rubrics: Rubric[];
  onRubricsChange: (rubrics: Rubric[]) => void;
  rubricVariables: string[];
  disabled?: boolean;
  model?: ProfilingModelChoice;
}) {
  const { variables } = useVariableCatalog();
  const pool = [...variables, ...extraVariables];
  // Active alert schema feeds the variable workspace (field picker, inherited
  // rules, typed generation). A failure just falls back to free paths.
  const schemaQuery = useQuery({
    queryKey: ["alertSchema", "active"],
    queryFn: () => getActiveAlertSchema(),
    staleTime: 60_000,
  });

  const updateStrategy = (index: number, patch: Partial<ProfilingStrategy>) => {
    const strategies = value.strategies.map((s, i) => (i === index ? { ...s, ...patch } : s));
    onChange({ ...value, strategies });
  };

  return (
    <section className="space-y-6 rounded-xl border border-border bg-card p-5 shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
      <fieldset disabled={disabled}>
        <FeatureRecipeWorkspace
          value={value.fieldEnrichment}
          onChange={(fieldEnrichment) => onChange({ ...value, fieldEnrichment })}
          dataset=""
          target=""
          availableFields={variables}
          onValidity={() => {}}
          schema={schemaQuery.data ?? null}
        />
      </fieldset>
      <div className="space-y-3">
        <p className="text-[12px] text-text-secondary">
          Las tres estrategias se ejecutan en este orden y pueden usar las variables base y las
          variables definidas arriba.
        </p>
        {PROFILING_STRATEGY_KEYS.map((key, index) => {
          const strategy = value.strategies.find((s) => s.key === key) ?? value.strategies[index];
          return (
            <ProfilingStrategyCard
              key={key}
              index={index}
              strategyKey={key}
              strategy={strategy}
              pool={pool}
              disabled={disabled}
              model={model}
              onUpdate={(patch) => updateStrategy(index, patch)}
            />
          );
        })}
      </div>
      <SegmentRubricsSection
        value={rubrics}
        onChange={onRubricsChange}
        variables={[...extraVariables, ...rubricVariables]}
        disabled={disabled}
      />
    </section>
  );
}
// Own component (not inlined in the .map() above) so each of the 3
// strategies owns its own textarea refs/cursor state for the "insert
// variable at cursor" wiring - plain useRef inside a loop body would break
// the rules of hooks, but a fixed-size list of component instances is fine.
function ProfilingStrategyCard({
  index,
  strategyKey,
  strategy,
  pool,
  disabled,
  model,
  onUpdate,
}: {
  index: number;
  strategyKey: ProfilingStrategyKey;
  strategy: ProfilingStrategy;
  pool: string[];
  disabled?: boolean;
  model?: ProfilingModelChoice;
  onUpdate: (patch: Partial<ProfilingStrategy>) => void;
}) {
  const mainPromptRef = useRef<HTMLTextAreaElement>(null);
  const mainPromptSelection = useRef<{ start: number; end: number } | null>(null);

  // Patches the prompt text and its promptVars list in ONE onUpdate call -
  // two separate onUpdate calls in the same tick would each close over the
  // same pre-update `strategy`/`value.strategies` and the second would
  // clobber the first (stale-closure double setState).
  const insertToken = (variable: string) => {
    const { next, cursor } = spliceToken(
      strategy.mainPrompt,
      mainPromptSelection.current,
      `{${variable}}`,
    );
    onUpdate({ mainPrompt: next, mainPromptVars: [...strategy.mainPromptVars, variable] });
    mainPromptSelection.current = { start: cursor, end: cursor };
    requestAnimationFrame(() => {
      mainPromptRef.current?.focus();
      mainPromptRef.current?.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <section className="bg-card rounded-xl border border-border shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
      <div className="px-6 py-4 border-b border-border">
        <h3 className="text-[13px] font-semibold text-text-primary">
          {index + 1}. {PROFILING_STRATEGY_LABELS[strategyKey]}
        </h3>
      </div>
      <div className="p-6 space-y-5">
        <Field label="Prompt">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-surface rounded-lg border border-border p-1 w-fit">
              {MAIN_PROMPT_MODE_OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => onUpdate({ mainPromptMode: o.key })}
                  disabled={disabled}
                  className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors disabled:opacity-50 ${
                    strategy.mainPromptMode === o.key
                      ? "bg-primary text-white"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {model && strategy.mainPromptMode === "llm" && (
              <LlmElementSelect
                inline
                element="profiling"
                idSuffix={`-${strategyKey}`}
                value={model.value}
                inherited={model.inherited}
                scope={`${model.scope} · el mismo modelo para todas las estrategias con LLM`}
                disabled={disabled}
                onChange={model.onChange}
              />
            )}
          </div>
          <p className="text-[11px] text-text-secondary mb-1.5">
            {strategy.mainPromptMode === "fstring"
              ? "Sin LLM: los placeholders {variable} se sustituyen directamente por su valor y el resultado se usa tal cual."
              : "Se envía a un LLM como prompt; algunas secciones se reemplazan por variables antes de enviarlo."}
          </p>
          {strategy.mainPromptMode === "llm" && (
            <MagicPromptButton
              step={`Perfilamiento: ${PROFILING_STRATEGY_LABELS[strategyKey]}`}
              prompt={strategy.mainPrompt}
              variables={pool}
              disabled={disabled}
              onGenerated={(mainPrompt, mainPromptVars) => onUpdate({ mainPrompt, mainPromptVars })}
            />
          )}
          <textarea
            ref={mainPromptRef}
            value={strategy.mainPrompt}
            onChange={(e) => onUpdate({ mainPrompt: e.target.value })}
            onBlur={(e) =>
              onUpdate({
                mainPromptVars: variablesInPrompt(e.target.value).filter((variable) =>
                  pool.includes(variable),
                ),
              })
            }
            onSelect={(e) => {
              mainPromptSelection.current = {
                start: e.currentTarget.selectionStart,
                end: e.currentTarget.selectionEnd,
              };
            }}
            onFocus={(e) => {
              mainPromptSelection.current = {
                start: e.currentTarget.selectionStart,
                end: e.currentTarget.selectionEnd,
              };
            }}
            rows={3}
            disabled={disabled}
            className="w-full rounded-md border border-border px-3 py-2 text-[13px] focus:outline-none focus:border-primary resize-none disabled:opacity-50"
          />
          <div className="mt-2">
            <p className="text-[11px] font-medium text-text-secondary mb-1.5">
              Variables usadas en este prompt
            </p>
            <VariablePicker
              value={strategy.mainPromptVars}
              onChange={(v) => onUpdate({ mainPromptVars: v })}
              pool={pool}
              prompt={strategy.mainPrompt}
              onInsert={insertToken}
            />
          </div>
        </Field>
      </div>
    </section>
  );
}
