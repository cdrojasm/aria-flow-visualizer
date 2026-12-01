import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { SideDrawer } from "@/components/ui/side-drawer";
import {
  confirmConfigurationDraft,
  confirmFeatureDraft,
  getConfigurationDraft,
  getFeatureDraft,
  type AgentConfigurationDraft,
  type AgentConfigurationDraftItem,
  type AgentDraftCheck,
  type AgentFeatureDraft,
  type AgentFeatureDraftItem,
} from "@/lib/api/agent.functions";

export type MultiItemDraft =
  | { kind: "feature"; draft: AgentFeatureDraft }
  | { kind: "configuration"; draft: AgentConfigurationDraft };

const PAGE_SIZE = 25;

const CHECK_LABELS: Record<string, string> = {
  INVALID_RECIPE: "La receta no cumple el contrato del motor de features",
  TARGET_LEAKAGE: "Lee el desenlace o un dato posterior a la decisión (fuga)",
  UNKNOWN_WATCHLIST: "Usa una watchlist que no existe o está inactiva",
  DUPLICATE_FEATURE: "Ya existe una feature o plantilla con ese nombre",
  PERSONAL_DATA_REDACTED: "Contenía datos personales",
  PATH_OR_VALUE_INVALID: "La ruta no existe o el valor no tiene el tipo esperado",
  PROTECTED_SETTING: "Es un control del propio asistente y no se puede proponer",
  PERSONAL_DATA: "El valor contiene datos personales",
  ACTIVE_CONFIGURATION_REQUIRED: "No hay una configuración activa",
  BELONGS_TO_OPERATION: "Ese valor vive en la sección Operación; propónlo allí",
  SECTION_NOT_ALLOWED: "Sección no permitida para tu rol",
};

const TARGET_LABELS: Record<AgentConfigurationDraftItem["target"], [string, string]> = {
  configuration: [
    "Nueva versión de configuración",
    "Se crea una versión nueva sin activar; se despliega con el flujo de solicitudes y aprobación.",
  ],
  operation: ["Operación", "Se aplica de inmediato al confirmar."],
  assistant_optimizer: ["Asistente y optimizador", "Se aplica de inmediato al confirmar."],
};

function failedChecks(checks: AgentDraftCheck[]) {
  return checks.filter((check) => check.status === "FAIL");
}

function display(value: unknown) {
  if (value === undefined || value === null || value === "") return "—";
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function MultiItemDraftDrawer({
  sessionId,
  value,
  open,
  onOpenChange,
  onChange,
}: {
  sessionId: string;
  value: MultiItemDraft | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (next: MultiItemDraft) => void;
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState(PAGE_SIZE);

  const refresh = async () => {
    if (!value) return;
    const next =
      value.kind === "feature"
        ? ({
            kind: "feature",
            draft: await getFeatureDraft(sessionId, value.draft.package_id),
          } as const)
        : ({
            kind: "configuration",
            draft: await getConfigurationDraft(sessionId, value.draft.package_id),
          } as const);
    onChange(next);
    await queryClient.invalidateQueries({
      predicate: (query) =>
        /feature|template|configuration|operational|assistant|setting/i.test(
          String(query.queryKey[0] ?? ""),
        ),
    });
  };

  const confirm = useMutation({
    mutationFn: async (itemIds: string[]) => {
      if (!value) return;
      const apply = value.kind === "feature" ? confirmFeatureDraft : confirmConfigurationDraft;
      for (const itemId of itemIds) {
        setPending(itemId);
        try {
          await apply(sessionId, value.draft.package_id, itemId);
        } catch (error) {
          const text = error instanceof Error ? error.message : "";
          setErrors((current) => ({
            ...current,
            [itemId]: text.includes("DRAFT_STALE")
              ? "Cambió desde que se generó el borrador; vuelve a generarlo."
              : text.includes("422")
                ? "La aplicación rechazó el cambio por validación."
                : "No se pudo confirmar.",
          }));
        }
      }
    },
    onSettled: async () => {
      setPending(null);
      setArmed(null);
      await refresh();
    },
  });

  if (!value) return null;
  const { draft } = value;
  const items = draft.content.items as (AgentFeatureDraftItem | AgentConfigurationDraftItem)[];
  const confirmed = draft.confirmed_items ?? {};
  const confirmable = items.filter(
    (item) => item.verification_status === "PASS" && !confirmed[item.item_id],
  );
  const title =
    value.kind === "feature"
      ? `Propuesta de ${items.length} ${items.length === 1 ? "feature" : "features"}`
      : "Propuesta de cambios de configuración";

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Cada elemento se verificó por separado y se confirma por separado."
      proposedByAria
      size="lg"
      footer={
        value.kind === "feature" ? (
          <button
            type="button"
            data-testid="confirm-all-valid"
            disabled={!confirmable.length || confirm.isPending}
            onClick={() => confirm.mutate(confirmable.map((item) => item.item_id))}
            className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Confirmar todas las válidas ({confirmable.length})
          </button>
        ) : null
      }
    >
      <div className="space-y-3 text-xs" data-testid="multi-item-draft">
        {draft.content.summary ? <p className="text-sm">{draft.content.summary}</p> : null}
        {draft.content.tools_used?.length ? (
          <p className="text-text-secondary">
            Consultó: {[...new Set(draft.content.tools_used)].join(", ")}
          </p>
        ) : null}
        {draft.content.questions?.length ? (
          <div className="rounded-md border border-warning/40 bg-warning/10 p-2">
            <p className="font-semibold">Preguntas del agente</p>
            <ul className="list-disc pl-5">
              {draft.content.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {draft.content.rejected_changes?.length ? (
          <div className="rounded-md border border-border p-2" data-testid="rejected-changes">
            <p className="font-semibold">Cambios que el agente no puede proponer</p>
            <ul className="mt-1 space-y-0.5">
              {draft.content.rejected_changes.map(({ change, error_code }, index) => {
                const detail = (change ?? {}) as { section?: string; path?: string };
                return (
                  <li key={index}>
                    <span className="font-mono">
                      {[detail.section, detail.path].filter(Boolean).join(" · ") || "—"}
                    </span>
                    : {CHECK_LABELS[error_code] ?? error_code}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        <p className="text-text-secondary">
          {items.length - failedCount(items)} válidas · {failedCount(items)} con problemas ·{" "}
          {Object.keys(confirmed).length} confirmadas
        </p>
        {items.slice(0, visible).map((item) => {
          const done = Boolean(confirmed[item.item_id]);
          const ok = item.verification_status === "PASS";
          return (
            <article
              key={item.item_id}
              data-testid="draft-item"
              className="space-y-2 rounded-lg border border-border p-3"
            >
              <header className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1 text-sm font-semibold">
                    {ok ? (
                      <CheckCircle2 className="h-4 w-4 text-success" aria-label="Válida" />
                    ) : (
                      <XCircle className="h-4 w-4 text-danger" aria-label="Con problemas" />
                    )}
                    {item.item_type === "model_feature"
                      ? item.draft.name
                      : TARGET_LABELS[item.target][0]}
                  </p>
                  {item.item_type === "model_feature" ? (
                    <p className="text-text-secondary">{item.draft.description}</p>
                  ) : (
                    <p className="text-text-secondary">{TARGET_LABELS[item.target][1]}</p>
                  )}
                </div>
                {done ? (
                  <span className="shrink-0 rounded bg-success/15 px-2 py-1 text-success">
                    Confirmada
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!ok || confirm.isPending}
                    onClick={() =>
                      armed === item.item_id
                        ? confirm.mutate([item.item_id])
                        : setArmed(item.item_id)
                    }
                    className="shrink-0 rounded-md bg-primary px-2 py-1 font-semibold text-white disabled:opacity-50"
                  >
                    {pending === item.item_id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : armed === item.item_id ? (
                      item.item_type === "model_feature" || item.target === "configuration" ? (
                        "Sí, confirmar"
                      ) : (
                        "Sí, aplicar ahora"
                      )
                    ) : (
                      "Confirmar"
                    )}
                  </button>
                )}
              </header>
              {failedChecks(item.checks).length > 0 && (
                <ul className="rounded-md border border-danger/40 bg-danger/10 p-2 text-danger">
                  {failedChecks(item.checks).map((check) => (
                    <li key={check.check}>
                      {CHECK_LABELS[check.error_code ?? ""] ?? check.error_code}
                      {check.message ? `: ${check.message}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              {item.item_type === "model_feature" ? (
                <FeatureDetail item={item} />
              ) : (
                <ChangeTable item={item} />
              )}
              {errors[item.item_id] && <p className="text-danger">{errors[item.item_id]}</p>}
            </article>
          );
        })}
        {items.length > visible && (
          <button
            type="button"
            onClick={() => setVisible((count) => count + PAGE_SIZE)}
            className="w-full rounded-md border border-border py-2"
          >
            Mostrar {Math.min(PAGE_SIZE, items.length - visible)} más de {items.length - visible}{" "}
            restantes
          </button>
        )}
      </div>
    </SideDrawer>
  );
}

function failedCount(items: { verification_status: string }[]) {
  return items.filter((item) => item.verification_status !== "PASS").length;
}

function FeatureDetail({ item }: { item: AgentFeatureDraftItem }) {
  const identifiers = item.checks.find((check) => check.check === "identifiers")?.message;
  return (
    <>
      {item.draft.rationale ? <p>{item.draft.rationale}</p> : null}
      {identifiers ? (
        <p className="text-warning">
          Usa identificadores ({identifiers}): revisa que sea para comparar contra una lista y no
          como variable directa.
        </p>
      ) : null}
      <details>
        <summary className="cursor-pointer text-text-secondary">Receta</summary>
        <pre className="mt-1 overflow-x-auto rounded bg-card p-2">
          {JSON.stringify(item.draft.definition, null, 2)}
        </pre>
      </details>
    </>
  );
}

function ChangeTable({ item }: { item: AgentConfigurationDraftItem }) {
  return (
    <table className="w-full text-left">
      <thead>
        <tr className="text-text-secondary">
          <th className="py-1 pr-2 font-medium">Ruta</th>
          <th className="py-1 pr-2 font-medium">Antes</th>
          <th className="py-1 pr-2 font-medium">Después</th>
        </tr>
      </thead>
      <tbody>
        {item.draft.changes.map((change) => (
          <tr key={change.path} className="border-t border-border align-top">
            <td className="py-1 pr-2 font-mono">
              {change.path}
              {change.reason ? (
                <span className="block font-sans text-text-secondary">{change.reason}</span>
              ) : null}
              {change.error_code ? (
                <span className="block font-sans text-danger">
                  {CHECK_LABELS[change.error_code] ?? change.error_code}
                </span>
              ) : null}
            </td>
            <td className="py-1 pr-2 font-mono">{display(change.before)}</td>
            <td className="py-1 pr-2 font-mono">{display(change.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
