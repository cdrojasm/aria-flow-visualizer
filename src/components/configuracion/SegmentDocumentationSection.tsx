import type { ReactNode } from "react";
import { useRef } from "react";

import type { DocumentationConfig, DocumentationStrategy } from "@/data/configs";
import { useVariableCatalog } from "@/hooks/useVariableCatalog";
import { Field, VariablePicker } from "./shared/FormControls";
import { MagicPromptButton } from "./shared/MagicPromptButton";
import { PromptEditor, type PromptEditorHandle } from "./shared/PromptEditor";
import { spliceToken, variablesInPrompt } from "./shared/promptTokens";

const STRATEGY_OPTIONS: { key: DocumentationStrategy; label: string }[] = [
  { key: "template", label: "Plantilla" },
  { key: "agent", label: "Agente" },
];

/* ─── Documentación (Phase 5) ───────────────────────────
   "One of the both components will be activated" - only the fields
   matching `value.strategy` are editable; the other pair stays visible
   but disabled, so switching back and forth doesn't lose what was typed. */

export function SegmentDocumentationSection({
  value,
  onChange,
  extraVariables,
  disabled,
  modelControl,
}: {
  value: DocumentationConfig;
  onChange: (value: DocumentationConfig) => void;
  extraVariables: string[];
  disabled?: boolean;
  /** Model that writes the final documentation. */
  modelControl?: ReactNode;
}) {
  const templateRef = useRef<PromptEditorHandle>(null);
  const agentPromptRef = useRef<PromptEditorHandle>(null);
  const { variables } = useVariableCatalog();
  const pool = [...variables, ...extraVariables];

  return (
    <section className="bg-card rounded-xl border border-border shadow-[0_1px_4px_rgba(0,0,0,0.06)] divide-y divide-border">
      <div className="px-6 py-4">
        <h2 className="text-[14px] font-semibold text-text-primary">Estrategia de documentación</h2>
        <p className="text-[12px] text-text-secondary mt-0.5">
          Solo uno de los dos componentes se activa a la vez para generar la documentación final de
          la alerta.
        </p>
        {modelControl && <div className="mt-3 w-fit max-w-full">{modelControl}</div>}
        <div className="flex items-center gap-1 bg-surface rounded-lg border border-border p-1 w-fit mt-3">
          {STRATEGY_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => onChange({ ...value, strategy: o.key })}
              disabled={disabled}
              className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors disabled:opacity-50 ${
                value.strategy === o.key
                  ? "bg-primary text-white"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {value.strategy === "template" && (
        <div className="px-6 py-4 space-y-3">
          <div>
            <h3 className="text-[13px] font-semibold text-text-primary">Plantilla estática</h3>
            <p className="text-[12px] text-text-secondary mt-0.5">
              Texto con variables que se rellena directamente, sin pasar por un agente.
            </p>
          </div>
          <Field label="Plantilla">
            <PromptEditor
              ref={templateRef}
              value={value.template}
              onChange={(template) => onChange({ ...value, template })}
              onBlur={(template) =>
                onChange({
                  ...value,
                  templateVars: variablesInPrompt(template).filter((variable) =>
                    pool.includes(variable),
                  ),
                })
              }
              rows={5}
              disabled={disabled || value.strategy !== "template"}
              placeholder="Ej: Alerta clasificada como {taxonomia_asignada}, resultado final: {resultado_final}."
            />
            <div className="mt-2">
              <p className="text-[11px] font-medium text-text-secondary mb-1.5">
                Variables disponibles
              </p>
              <VariablePicker
                value={value.templateVars}
                onChange={(templateVars) => onChange({ ...value, templateVars })}
                pool={pool}
                prompt={value.template}
                onInsert={(v) => {
                  const { next, cursor } = spliceToken(
                    value.template,
                    templateRef.current?.getSelection() ?? null,
                    `{${v}}`,
                  );
                  onChange({ ...value, template: next, templateVars: [...value.templateVars, v] });
                  templateRef.current?.focusAt(cursor);
                }}
              />
            </div>
          </Field>
        </div>
      )}

      {value.strategy === "agent" && (
        <div className="px-6 py-4 space-y-3">
          <div>
            <h3 className="text-[13px] font-semibold text-text-primary">Agente de documentación</h3>
            <p className="text-[12px] text-text-secondary mt-0.5">
              El agente redacta la documentación final a partir de este prompt.
            </p>
          </div>
          <Field label="Prompt">
            <MagicPromptButton
              step="Documentación final de la alerta"
              prompt={value.agentPrompt}
              variables={pool}
              disabled={disabled || value.strategy !== "agent"}
              onGenerated={(agentPrompt, agentPromptVars) =>
                onChange({ ...value, agentPrompt, agentPromptVars })
              }
            />
            <PromptEditor
              ref={agentPromptRef}
              value={value.agentPrompt}
              onChange={(agentPrompt) => onChange({ ...value, agentPrompt })}
              onBlur={(agentPrompt) =>
                onChange({
                  ...value,
                  agentPromptVars: variablesInPrompt(agentPrompt).filter((variable) =>
                    pool.includes(variable),
                  ),
                })
              }
              rows={5}
              disabled={disabled || value.strategy !== "agent"}
              placeholder="Ej: Redacta un resumen de la alerta usando {cot_cadena_de_razonamiento} y {taxonomia_asignada}."
            />
            <div className="mt-2">
              <p className="text-[11px] font-medium text-text-secondary mb-1.5">
                Variables disponibles
              </p>
              <VariablePicker
                value={value.agentPromptVars}
                onChange={(agentPromptVars) => onChange({ ...value, agentPromptVars })}
                pool={pool}
                prompt={value.agentPrompt}
                onInsert={(v) => {
                  const { next, cursor } = spliceToken(
                    value.agentPrompt,
                    agentPromptRef.current?.getSelection() ?? null,
                    `{${v}}`,
                  );
                  onChange({
                    ...value,
                    agentPrompt: next,
                    agentPromptVars: [...value.agentPromptVars, v],
                  });
                  agentPromptRef.current?.focusAt(cursor);
                }}
              />
            </div>
          </Field>
        </div>
      )}
    </section>
  );
}
