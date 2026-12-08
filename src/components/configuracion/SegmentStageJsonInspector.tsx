import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { getActiveAlertSchema, type AlertSchemaVersion } from "@/lib/api/alertSchema.functions";
import { FIELD_ROLE_LABELS, deriveFieldRole } from "@/lib/alertSchemaRoles";

type Stage =
  | "parser"
  | "deterministic"
  | "profiling"
  | "detector"
  | "detectorAdversarial"
  | "classification"
  | "adversarial"
  | "analyst"
  | "executor"
  | "modelo";

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          item !== null && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

// Shared "Herramientas del agente" block (AgentToolsSection), same for
// Detector, both Adversarials and Clasificación.
function agentTools(config: Record<string, unknown>): string[] {
  const research = asRecord(config.delegatedResearch);
  return [
    ...(config.watchlistEnabled ? ["watchlist"] : []),
    ...(config.calculatorEnabled ? ["calculator"] : []),
    ...(config.useXgboostModel ? ["xgboost_model"] : []),
    ...(asRecord(research.vectorStore).enabled ? ["vector_store_search"] : []),
    ...(asRecord(research.historyPandas).enabled ? ["history_analysis"] : []),
  ];
}

const outputFor = (stage: Stage, value: unknown) => {
  const config = asRecord(value);

  switch (stage) {
    case "parser":
      return {
        normalizedFields: asRecords(config.fields).map((field) => ({
          source: field.sourceField,
          alias: field.alias,
          type: field.type,
        })),
      };
    case "deterministic":
      return {
        decisions: asRecords(config.rules).map((rule) => ({
          variable: rule.variable,
          decision: rule.decision,
          ariaAction: rule.ariaAction,
        })),
      };
    case "profiling":
      return {
        variables: asRecords(asRecord(config.fieldEnrichment).recipes)
          .filter((recipe) => recipe.enabled)
          .map((recipe) => recipe.name),
        strategies: asRecords(config.strategies).map((strategy) => strategy.key),
        rubrics: asRecords(config.rubrics).map((rubric) => rubric.name),
      };
    case "detector":
      return {
        detection: "resultado_de_deteccion",
        outputLabels: asList(config.outputLabels),
        tools: agentTools(config),
      };
    case "detectorAdversarial":
      return {
        validation: "retroalimentacion_adversarial_detector",
        cycles: config.maxCycles ?? 0,
        maxThoughtIterations: config.maxThoughtIterations ?? 5,
        outputLabels: asList(config.outputLabels),
        tools: agentTools(config),
      };
    case "classification":
      return {
        classification: "resultado_de_clasificacion",
        tools: agentTools(config),
        maxThoughtIterations: config.maxThoughtIterations ?? 5,
      };
    case "adversarial":
      return {
        validation: "retroalimentacion_adversarial",
        cycles: config.maxCycles ?? 0,
        tools: agentTools(config),
      };
    case "analyst":
      return { resolution: "resolucion_del_analista", variables: asList(config.promptVars) };
    case "executor":
      return {
        aricComment: "comentario_de_marcacion",
        voicebot: Boolean(config.voicebotCall),
        document:
          asRecord(config.documentador).strategy === "template"
            ? "documentacion_por_plantilla"
            : "documentacion_por_agente",
        analystConcept: "concepto_para_analista",
      };
    case "modelo":
      return { score: value ? "puntaje_del_modelo" : null, modelId: value ?? null };
  }
};

/** A transparent contract preview: configuration consumed by the stage and the fields it produces. */
export function SegmentStageJsonInspector({ stage, value }: { stage: Stage; value: unknown }) {
  const inputs = value;
  const outputs = outputFor(stage, value);
  // Every stage reads the alert as shaped by the active schema.
  const activeSchema = useQuery({
    queryKey: ["alertSchema", "active"],
    queryFn: getActiveAlertSchema,
  });

  return (
    <details className="group rounded-xl border border-border bg-card p-4 shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold text-text-primary">
        Visualizador de contrato JSON
        <ChevronDown className="h-4 w-4 text-text-secondary transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-4 grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
        <JsonBlock label="Entradas" value={inputs} />
        <JsonBlock label="Salidas" value={outputs} />
      </div>
      <ActiveSchemaBlock
        schema={activeSchema.data ?? null}
        loading={activeSchema.isLoading}
        failed={activeSchema.isError}
      />
    </details>
  );
}

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <h3 className="mb-2 text-[12px] font-medium text-text-primary">{label}</h3>
      <pre className="max-h-80 overflow-auto rounded-lg bg-muted/30 p-3 font-mono text-[12px] leading-5 text-text-secondary">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

/** The active alert schema: the contract of the alert every stage receives. */
export function ActiveSchemaBlock({
  schema,
  loading,
  failed,
}: {
  schema: AlertSchemaVersion | null;
  loading: boolean;
  failed: boolean;
}) {
  const roleByField = new Map(
    Object.entries(schema?.field_roles ?? {}).map(([role, fieldId]) => [fieldId, role]),
  );
  return (
    <section data-testid="contract-active-schema" className="mt-4 border-t border-border pt-4">
      <h3 className="mb-2 text-[12px] font-medium text-text-primary">
        {loading
          ? "Esquema de alerta activo: cargando…"
          : failed
            ? "Esquema de alerta activo: no se pudo consultar"
            : schema
              ? `Esquema de alerta activo: v${schema.version} · ${schema.fields.length} campos`
              : "Esquema de alerta activo: no hay una versión activa"}
      </h3>
      {schema && schema.fields.length > 0 && (
        <div className="max-h-80 overflow-auto rounded-lg bg-muted/30">
          <table className="w-full text-left font-mono text-[12px] text-text-secondary">
            <thead>
              <tr className="text-text-primary">
                <th className="px-3 py-1.5 font-medium">Campo</th>
                <th className="px-3 py-1.5 font-medium">Tipo</th>
                <th className="px-3 py-1.5 font-medium">Rol</th>
                <th className="px-3 py-1.5 font-medium">Ubicación</th>
                <th className="px-3 py-1.5 font-medium">Esencial</th>
              </tr>
            </thead>
            <tbody>
              {schema.fields.map((field) => (
                <tr key={field.id} data-testid={`contract-field-${field.id}`}>
                  <td className="px-3 py-1">{field.field}</td>
                  <td className="px-3 py-1">{field.type}</td>
                  <td className="px-3 py-1">{FIELD_ROLE_LABELS[deriveFieldRole(field)]}</td>
                  <td className="px-3 py-1">
                    {field.data_source}:{field.field_ds_loc || "—"}
                  </td>
                  <td className="px-3 py-1">{roleByField.get(field.id) ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
