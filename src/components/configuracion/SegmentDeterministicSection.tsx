import { useQuery } from "@tanstack/react-query";

import type { DeterministicConfig, DeterministicRule } from "@/data/configs";
import { listResolutionMethods } from "@/lib/api/resolutionMethod.functions";
import { useVariableCatalog } from "@/hooks/useVariableCatalog";
import { RuleOperatorGuide } from "./RuleOperatorHelp";
import { RuleConditionEditor } from "./SegmentRubricsSection";
import { ResolutionMethodPicker } from "./shared/ResolutionMethodPicker";

export function SegmentDeterministicSection({
  value,
  onChange,
  disabled,
}: {
  value: DeterministicConfig;
  onChange: (value: DeterministicConfig) => void;
  disabled?: boolean;
}) {
  const { variables } = useVariableCatalog();
  const methodsQuery = useQuery({
    queryKey: ["resolutionMethods", "active"],
    queryFn: () => listResolutionMethods({ data: { activeOnly: true } }),
  });
  const rules = value.rules;
  const updateRules = (next: DeterministicRule[]) => onChange({ ...value, rules: next });
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border bg-card shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
        <div className="border-b border-border px-5 py-4">
          <h3 className="text-[14px] font-semibold text-text-primary">
            Decisiones determinísticas
          </h3>
          <p className="mt-0.5 text-[12px] text-text-secondary">
            Cuando una condición se cumple, la alerta se resuelve sin depender de un modelo con el
            método elegido (solo vías de bloqueo). Los métodos se definen en Configuración → Métodos
            de resolución.
          </p>
        </div>
        <div className="space-y-3 p-5">
          <RuleOperatorGuide />
          {rules.map((rule) => (
            <div key={rule.id} className="space-y-2">
              <RuleConditionEditor
                value={[rule]}
                onChange={(next) =>
                  updateRules(
                    next.length
                      ? rules.map((item) =>
                          item.id === rule.id ? { ...next[0], resolution: item.resolution } : item,
                        )
                      : rules.filter((item) => item.id !== rule.id),
                  )
                }
                variables={variables}
                disabled={disabled}
                showScore={false}
                allowAdd={false}
              />
              <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                <span className="pt-2.5">Resolución</span>
                <div className="w-full max-w-md" data-testid="deterministic-resolution">
                  <ResolutionMethodPicker
                    name="Método de resolución"
                    disabled={disabled}
                    resolutionMethods={methodsQuery.data ?? []}
                    allowedTags={["block_soft", "block_hard"]}
                    value={rule.resolution}
                    onChange={(resolution) =>
                      updateRules(
                        rules.map((item) => (item.id === rule.id ? { ...item, resolution } : item)),
                      )
                    }
                  />
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              updateRules([
                ...rules,
                {
                  id: crypto.randomUUID(),
                  variable: "",
                  comparison: "gt",
                  values: [""],
                  score: 0,
                  resolution: { resolutionTag: "block_soft", resolutionMethodId: null },
                },
              ])
            }
            className="text-[12px] font-medium text-primary hover:underline disabled:opacity-50"
          >
            + Agregar decisión
          </button>
        </div>
      </section>
    </div>
  );
}
