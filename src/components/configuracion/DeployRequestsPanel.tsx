import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eye,
  Search,
  Undo2,
  XCircle,
} from "lucide-react";
import type {
  ConfigurationDeployRequest,
  ConfigurationDeployRequestStatus,
} from "@/lib/api/configurations.functions";
import { SideDrawer } from "@/components/ui/side-drawer";
import {
  getTestRun,
  type TestRunDetailResponse,
  type TestRunResponse,
} from "@/lib/api/testing.functions";
import { isFinishedTestRun } from "@/lib/deployGate";

type SortKey = "requested_at" | "requested_by" | "status";
type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string; className: string }[] = [
  { key: "requested_by", label: "Solicitante", className: "w-44" },
  { key: "requested_at", label: "Recientes", className: "w-36" },
  { key: "status", label: "Estado", className: "w-40" },
];

function compare(a: ConfigurationDeployRequest, b: ConfigurationDeployRequest, key: SortKey) {
  if (key === "requested_at") return Date.parse(a.requested_at) - Date.parse(b.requested_at);
  return a[key].localeCompare(b[key], "es", { sensitivity: "base" });
}

type StatusFilter = "all" | ConfigurationDeployRequestStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos los estados" },
  { value: "pending", label: "Pendientes" },
  { value: "approved", label: "Aprobadas" },
  { value: "rejected", label: "Rechazadas" },
  { value: "withdrawn", label: "Retiradas" },
];

const MAX_REASON_LENGTH = 2000;

function formatDetailValue(value: unknown) {
  if (value === null || value === undefined) return "—";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

type ReasonDialog = { mode: "reject" | "withdraw"; request: ConfigurationDeployRequest };

function StatusBadge({ request }: { request: ConfigurationDeployRequest }) {
  if (request.status === "pending")
    return (
      <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
        Pendiente
      </span>
    );
  if (request.status === "approved")
    return (
      <span className="text-[11px] font-medium text-success">
        Aprobada por {request.approved_by ?? "—"}
      </span>
    );
  const rejected = request.status === "rejected";
  return (
    <div className="space-y-0.5">
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${rejected ? "bg-danger/10 text-danger" : "bg-surface text-text-secondary"}`}
      >
        {rejected ? "Rechazada" : "Retirada"}
      </span>
      <p
        className="truncate text-[11px] text-text-secondary"
        title={request.closed_by ?? undefined}
      >
        por {request.closed_by ?? "—"}
      </p>
      {request.close_reason && (
        <p
          className="truncate text-[11px] text-text-secondary"
          title={request.close_reason}
          data-testid="deploy-request-close-reason"
        >
          «{request.close_reason}»
        </p>
      )}
    </div>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

type Props = {
  requests: ConfigurationDeployRequest[];
  testRuns: TestRunResponse[];
  isLoading: boolean;
  isError: boolean;
  error: string | null;
  isStale: (request: ConfigurationDeployRequest) => boolean;
  approving: boolean;
  onApprove: (id: string) => void;
  // Release approvers (manager, release_manager) approve and reject; the
  // requester (and a manager) may withdraw. Defaults keep the approver view.
  canApprove?: boolean;
  canReject?: boolean;
  canWithdraw?: (request: ConfigurationDeployRequest) => boolean;
  canViewDetails?: boolean;
  closing?: boolean;
  onReject?: (id: string, reason: string) => Promise<void>;
  onWithdraw?: (id: string, reason: string | null) => Promise<void>;
};

/**
 * Collapsible list of deploy requests: search by title, sortable columns
 * (most recent, requester, status) and a bounded scroll area so a long
 * history never pushes the rest of the page down.
 */
export function DeployRequestsPanel({
  requests,
  testRuns,
  isLoading,
  isError,
  error,
  isStale,
  approving,
  onApprove,
  canApprove = true,
  canReject = false,
  canWithdraw = () => false,
  canViewDetails = false,
  closing = false,
  onReject,
  onWithdraw,
}: Props) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dialog, setDialog] = useState<ReasonDialog | null>(null);
  const [detailRequest, setDetailRequest] = useState<ConfigurationDeployRequest | null>(null);
  const [reason, setReason] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  const openDialog = (mode: ReasonDialog["mode"], request: ConfigurationDeployRequest) => {
    setDialog({ mode, request });
    setReason("");
    setDialogError(null);
  };
  const closeDialog = () => {
    if (closing) return;
    setDialog(null);
  };
  const reasonRequired = dialog?.mode === "reject";
  const submitDialog = async () => {
    if (!dialog) return;
    const trimmed = reason.trim();
    if (reasonRequired && !trimmed) {
      setDialogError("Indica el motivo del rechazo.");
      return;
    }
    try {
      if (dialog.mode === "reject") await onReject?.(dialog.request.id, trimmed);
      else await onWithdraw?.(dialog.request.id, trimmed || null);
      setDialog(null);
    } catch (error) {
      setDialogError(
        error instanceof Error ? error.message : "No se pudo actualizar la solicitud.",
      );
    }
  };
  const [sortKey, setSortKey] = useState<SortKey>("requested_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const pending = requests.filter((request) => request.status === "pending").length;

  const matchingRuns = (request: ConfigurationDeployRequest) =>
    testRuns.filter(
      (run) =>
        run.config?.configuration_ref?.configuration_id === request.target_configuration_id &&
        run.config.configuration_ref.version === request.target_version,
    );
  const finishedRun = (request: ConfigurationDeployRequest) =>
    matchingRuns(request).find(isFinishedTestRun);

  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("es");
    const filtered = requests.filter(
      (request) =>
        (statusFilter === "all" || request.status === statusFilter) &&
        (!needle || request.title.toLocaleLowerCase("es").includes(needle)),
    );
    const sign = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => sign * compare(a, b, sortKey));
  }, [requests, query, statusFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "requested_at" ? "desc" : "asc");
    }
  };

  return (
    <section
      data-testid="deploy-requests-panel"
      className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_4px_rgba(0,0,0,0.06)]"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-text-secondary">
            Solicitudes de despliegue
          </h2>
          <p className="mt-1 text-[12px] text-text-secondary">
            {canApprove
              ? "Aprueba una solicitud para promover exactamente la versión solicitada a producción, o recházala indicando el motivo."
              : "Sigue tus solicitudes y retíralas si ya no aplican."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-text-secondary">
            {pending} pendiente{pending === 1 ? "" : "s"} · {requests.length} en total
          </span>
          <ClipboardList className="h-5 w-5 text-primary" />
          <button
            type="button"
            aria-expanded={open}
            aria-controls="deploy-requests-body"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[12px] hover:bg-surface"
          >
            {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {open ? "Contraer" : "Expandir"}
          </button>
        </div>
      </div>

      {open && (
        <div id="deploy-requests-body" className="mt-4 space-y-3">
          {error && (
            <p
              className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger"
              role="alert"
            >
              {error}
            </p>
          )}
          {isLoading ? (
            <p className="text-[13px] text-text-secondary">Cargando solicitudes…</p>
          ) : isError ? (
            <p className="text-[13px] text-danger">No se pudieron cargar las solicitudes.</p>
          ) : requests.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-5 text-[13px] text-text-secondary">
              No hay solicitudes de despliegue.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative block w-full max-w-sm">
                  <span className="sr-only">Buscar solicitudes por título</span>
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-secondary" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar por título…"
                    className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-[12px] focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex items-center gap-2 text-[12px] text-text-secondary">
                  <span className="sr-only">Filtrar solicitudes por estado</span>
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                    aria-label="Filtrar por estado"
                    data-testid="deploy-request-status-filter"
                    className="h-8 rounded-md border border-border bg-background px-2 text-[12px] focus:border-primary focus:outline-none"
                  >
                    {STATUS_FILTERS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="max-h-96 overflow-auto rounded-lg border border-border">
                <table className="w-full table-fixed border-collapse text-left">
                  <thead className="sticky top-0 z-10 bg-surface text-[11px] uppercase tracking-wider text-text-secondary">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Solicitud</th>
                      {COLUMNS.map((column) => (
                        <th
                          key={column.key}
                          className={`${column.className} px-3 py-2 font-semibold`}
                          aria-sort={
                            sortKey === column.key
                              ? sortDir === "asc"
                                ? "ascending"
                                : "descending"
                              : "none"
                          }
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(column.key)}
                            className="inline-flex items-center gap-1 uppercase hover:text-text-primary"
                          >
                            {column.label}
                            {sortKey === column.key &&
                              (sortDir === "asc" ? (
                                <ArrowUp className="h-3 w-3" />
                              ) : (
                                <ArrowDown className="h-3 w-3" />
                              ))}
                          </button>
                        </th>
                      ))}
                      <th className="w-44 px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-[12px]">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={COLUMNS.length + 2} className="px-3 py-4 text-text-secondary">
                          {query
                            ? `Ninguna solicitud coincide con “${query}”.`
                            : "Ninguna solicitud tiene ese estado."}
                        </td>
                      </tr>
                    ) : (
                      rows.map((request) => {
                        const stale = request.status === "pending" && isStale(request);
                        const hasFinishedTest = Boolean(finishedRun(request));
                        return (
                          <tr
                            key={request.id}
                            data-testid="deploy-request-row"
                            data-request-id={request.id}
                            data-status={request.status}
                            className="align-top"
                          >
                            <td className="px-3 py-2">
                              <p
                                className="truncate text-[13px] font-semibold text-text-primary"
                                title={request.title}
                              >
                                {request.title}
                              </p>
                              <p className="truncate text-text-secondary" title={request.message}>
                                {request.message}
                              </p>
                              <p className="truncate text-[11px] text-text-secondary">
                                {request.target_configuration_id}:v{request.target_version}
                                {request.current_configuration_id
                                  ? ` · producción actual ${request.current_configuration_id}:v${request.current_version}`
                                  : ""}
                                {` · ${request.changes.length} cambios`}
                              </p>
                              {stale && (
                                <p className="mt-1 font-medium text-danger" role="alert">
                                  Obsoleta: producción cambió después de esta solicitud. Pide una
                                  nueva revisión antes de desplegar.
                                </p>
                              )}
                              {request.status === "pending" && !hasFinishedTest && (
                                <p className="mt-1 font-medium text-danger" role="alert">
                                  No hay una prueba terminada para esta versión. Ejecuta una prueba
                                  en Testing antes de aprobar el despliegue.
                                </p>
                              )}
                            </td>
                            <td
                              className="truncate px-3 py-2 text-text-primary"
                              title={request.requested_by}
                            >
                              {request.requested_by}
                            </td>
                            <td className="px-3 py-2 text-text-secondary">
                              {formatDate(request.requested_at)}
                            </td>
                            <td className="px-3 py-2">
                              <StatusBadge request={request} />
                            </td>
                            <td className="px-3 py-2 text-right">
                              {request.status === "pending" && (
                                <div className="flex flex-col items-end gap-1.5">
                                  {canApprove && (
                                    <button
                                      type="button"
                                      disabled={approving || closing || stale || !hasFinishedTest}
                                      onClick={() => onApprove(request.id)}
                                      className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" /> Aprobar y desplegar
                                    </button>
                                  )}
                                  {canReject && onReject && (
                                    <button
                                      type="button"
                                      disabled={approving || closing}
                                      onClick={() => openDialog("reject", request)}
                                      className="inline-flex items-center gap-1.5 rounded-md border border-danger/40 px-3 py-1 text-[12px] font-medium text-danger hover:bg-danger/10 disabled:opacity-50"
                                    >
                                      <XCircle className="h-3.5 w-3.5" /> Rechazar
                                    </button>
                                  )}
                                  {canWithdraw(request) && onWithdraw && (
                                    <button
                                      type="button"
                                      disabled={approving || closing}
                                      onClick={() => openDialog("withdraw", request)}
                                      className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-[12px] font-medium text-text-secondary hover:bg-surface disabled:opacity-50"
                                    >
                                      <Undo2 className="h-3.5 w-3.5" /> Retirar
                                    </button>
                                  )}
                                </div>
                              )}
                              {canViewDetails && (
                                <button
                                  type="button"
                                  onClick={() => setDetailRequest(request)}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-[12px] text-text-secondary hover:bg-surface"
                                >
                                  <Eye className="h-3.5 w-3.5" /> Ver detalle
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {dialog && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          onClick={closeDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="deploy-request-reason-title"
            className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="deploy-request-reason-title"
              className="text-[15px] font-semibold text-text-primary"
            >
              {dialog.mode === "reject" ? "Rechazar solicitud" : "Retirar solicitud"}
            </h3>
            <p className="text-[12px] text-text-secondary">
              {dialog.mode === "reject"
                ? "La solicitud quedará rechazada y no se podrá aprobar. Quien la pidió verá el motivo."
                : "La solicitud quedará retirada y no se podrá aprobar. Puedes crear otra cuando la versión esté lista."}{" "}
              <span className="font-medium text-text-primary">{dialog.request.title}</span>
            </p>
            <label className="block space-y-1 text-[12px] text-text-secondary">
              <span>{reasonRequired ? "Motivo (obligatorio)" : "Motivo (opcional)"}</span>
              <textarea
                value={reason}
                maxLength={MAX_REASON_LENGTH}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                aria-label="Motivo"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-[13px] text-text-primary focus:border-primary focus:outline-none"
              />
            </label>
            {dialogError && (
              <p role="alert" className="text-[12px] text-danger">
                {dialogError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeDialog}
                disabled={closing}
                className="rounded-md border border-border px-3 py-1.5 text-[12px] hover:bg-surface disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void submitDialog()}
                disabled={closing || (reasonRequired && !reason.trim())}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50 ${dialog.mode === "reject" ? "bg-danger hover:bg-danger/90" : "bg-primary hover:bg-primary/90"}`}
              >
                {dialog.mode === "reject" ? "Confirmar rechazo" : "Confirmar retiro"}
              </button>
            </div>
          </div>
        </div>
      )}

      <SideDrawer
        open={detailRequest !== null}
        onOpenChange={(next) => {
          if (!next) setDetailRequest(null);
        }}
        title="Detalle del despliegue"
        description={detailRequest?.title}
        size="xl"
      >
        {detailRequest && (
          <div className="space-y-5 overflow-y-auto p-6 text-[13px]">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-text-secondary">Configuración solicitada</dt>
                <dd className="font-medium text-text-primary">
                  {detailRequest.target_configuration_id}:v{detailRequest.target_version}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Configuración activa al solicitar</dt>
                <dd className="font-medium text-text-primary">
                  {detailRequest.current_configuration_id
                    ? `${detailRequest.current_configuration_id}:v${detailRequest.current_version}`
                    : "Sin configuración activa"}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Autor</dt>
                <dd className="font-medium text-text-primary">{detailRequest.requested_by}</dd>
              </div>
              <div>
                <dt className="text-text-secondary">Segmentos afectados</dt>
                <dd className="font-medium text-text-primary">
                  {Array.from(
                    new Set(
                      detailRequest.changes.flatMap((change) => {
                        const match = change.path.match(/^segments\.([^.]+)/);
                        return match ? [match[1]] : [];
                      }),
                    ),
                  ).join(", ") || "Cambios generales"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-text-secondary">Motivo</dt>
                <dd className="whitespace-pre-wrap text-text-primary">{detailRequest.message}</dd>
              </div>
            </dl>
            <DeployRequestTestResults
              runs={matchingRuns(detailRequest)}
              finishedRun={finishedRun(detailRequest) ?? null}
            />
            <section>
              <h3 className="mb-2 font-semibold text-text-primary">
                Diferencias contra la configuración activa
              </h3>
              {detailRequest.changes.length === 0 ? (
                <p className="text-text-secondary">No hay diferencias registradas.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-[12px]">
                    <thead className="bg-surface text-text-secondary">
                      <tr>
                        <th className="px-3 py-2">Campo</th>
                        <th className="px-3 py-2">Activo</th>
                        <th className="px-3 py-2">Propuesto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailRequest.changes.map((change) => (
                        <tr key={change.path} className="border-t border-border align-top">
                          <td className="max-w-64 break-words px-3 py-2 font-medium">
                            {change.path}
                          </td>
                          <td className="max-w-64 break-words px-3 py-2 text-text-secondary">
                            <pre className="whitespace-pre-wrap">
                              {formatDetailValue(change.previous)}
                            </pre>
                          </td>
                          <td className="max-w-64 break-words px-3 py-2 text-text-primary">
                            <pre className="whitespace-pre-wrap">
                              {formatDetailValue(change.proposed)}
                            </pre>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </SideDrawer>
    </section>
  );
}

function DeployRequestTestResults({
  runs,
  finishedRun,
}: {
  runs: TestRunResponse[];
  finishedRun: TestRunResponse | null;
}) {
  const [details, setDetails] = useState<TestRunDetailResponse | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(Boolean(finishedRun));
  const run = finishedRun ?? runs[0] ?? null;
  const finishedRunId = finishedRun?.id;

  useEffect(() => {
    let current = true;
    setDetails(null);
    setLoadingMetrics(Boolean(finishedRunId));
    if (!finishedRunId) {
      setLoadingMetrics(false);
      return () => {
        current = false;
      };
    }
    void getTestRun({ data: { id: finishedRunId } })
      .then((result) => {
        if (current) {
          setDetails(result);
          setLoadingMetrics(false);
        }
      })
      .catch(() => {
        if (current) {
          setDetails(null);
          setLoadingMetrics(false);
        }
      });
    return () => {
      current = false;
    };
  }, [finishedRunId]);

  const metrics = details?.ground_truth_metrics ?? details?.analyst_agreement_metrics;
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

  return (
    <section className="rounded-lg border border-border p-4" data-testid="deploy-request-tests">
      <h3 className="mb-2 font-semibold text-text-primary">Pruebas de la versión solicitada</h3>
      {!finishedRun && (
        <p
          className="mb-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger"
          role="alert"
        >
          {run
            ? "No hay una prueba terminada para esta versión. La aprobación y el despliegue están bloqueados."
            : "Esta versión todavía no tiene pruebas. Ejecuta una prueba en Testing antes de aprobar el despliegue."}
        </p>
      )}
      {run ? (
        <div className="space-y-1 text-[12px]">
          <p className="text-text-primary">
            Estado: <span className="font-medium">{run.status}</span> · Fallidos/total: {run.failed}
            /{run.total}
          </p>
          <a className="text-primary underline" href={`/testing/${encodeURIComponent(run.id)}`}>
            Ver prueba en Testing
          </a>
          {finishedRun && metrics && (
            <p className="text-text-secondary">
              Métricas ({details?.ground_truth_metrics ? "resultado real" : "acuerdo con analista"}
              ): precisión {percent(metrics.macro_precision)} · recall{" "}
              {percent(metrics.macro_recall)} · F1 {percent(metrics.macro_f1)}
            </p>
          )}
          {finishedRun && loadingMetrics && (
            <p className="text-text-secondary">Cargando métricas…</p>
          )}
          {finishedRun && !loadingMetrics && !metrics && (
            <p className="text-text-secondary">No hay métricas disponibles para esta ejecución.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}
