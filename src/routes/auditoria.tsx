import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { DashboardLayout } from "@/components/DashboardLayout";
import { PageHeader, FilterBar } from "@/components/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/input";
import {
  listAuditLogs,
  type ApiAuditLogEntry,
  type AuditLogFilters,
} from "@/lib/api/auditLog.functions";

export const Route = createFileRoute("/auditoria")({
  validateSearch: (search: Record<string, unknown>) => ({
    actor: typeof search.actor === "string" ? search.actor : undefined,
    actor_type: typeof search.actor_type === "string" ? search.actor_type : undefined,
    entity_type: typeof search.entity_type === "string" ? search.entity_type : undefined,
    entity_id: typeof search.entity_id === "string" ? search.entity_id : undefined,
    action: typeof search.action === "string" ? search.action : undefined,
    from_date: typeof search.from_date === "string" ? search.from_date : undefined,
    to_date: typeof search.to_date === "string" ? search.to_date : undefined,
  }),
  head: () => ({ meta: [{ title: "Auditoría - ARIA" }] }),
  component: AuditPage,
});

const ENTITY_LABELS: Record<string, string> = {
  http_endpoint: "Petición HTTP",
  archived_alert: "Alerta archivada",
  legal_hold: "Retención legal",
  watchlist: "Lista de vigilancia",
  library_flag: "Biblioteca · flag",
  library_modus_operandi: "Biblioteca · modus operandi",
  library_similar_case: "Biblioteca · caso similar",
  library_taxonomy: "Biblioteca · taxonomía",
  library_watchlist: "Biblioteca · watchlist",
  agent_objective: "Objetivo del agente",
  agent_release: "Release del agente",
  assistant_optimizer_settings: "Ajustes del optimizador",
  feature_template: "Plantilla de variable",
  mature_sampler_schema_mapping: "Muestreador de datasets",
};

const isoDay = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
};

const showValue = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? "—"
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

const columns: DataTableColumn<ApiAuditLogEntry>[] = [
  {
    key: "fecha",
    label: "Fecha",
    minWidth: 150,
    sortValue: (r) => new Date(r.fecha).getTime(),
    render: (r) => (
      <span className="tabular-nums">
        {new Date(r.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "medium" })}
      </span>
    ),
  },
  {
    key: "actor",
    label: "Usuario",
    minWidth: 160,
    sortValue: (r) => r.actor_id,
    render: (r) => (
      <span>
        {r.actor_id}
        <span className="ml-1 text-text-secondary">· {r.worker_name ?? r.actor_type}</span>
      </span>
    ),
  },
  {
    key: "accion",
    label: "Acción",
    minWidth: 130,
    sortValue: (r) => r.accion,
    render: (r) => r.accion,
  },
  {
    key: "entidad",
    label: "Objeto",
    minWidth: 180,
    sortValue: (r) => r.entidad_tipo,
    render: (r) => ENTITY_LABELS[r.entidad_tipo] ?? r.entidad_tipo,
  },
  {
    key: "entidad_id",
    label: "Identificador / alerta",
    minWidth: 180,
    sortValue: (r) => r.entidad_id ?? "",
    render: (r) => <span className="font-mono text-[11px]">{r.entidad_id ?? "—"}</span>,
  },
  {
    key: "cambios",
    label: "Cambios",
    minWidth: 200,
    render: (r) =>
      r.cambios?.length ? (
        <ul className="max-w-[360px] space-y-0.5">
          {r.cambios.map((change) => {
            const text = `${change.campo}: ${showValue(change.antes)} → ${showValue(change.despues)}`;
            return (
              <li key={change.campo} className="truncate" title={text}>
                {text}
              </li>
            );
          })}
        </ul>
      ) : (
        "—"
      ),
  },
  {
    key: "resultado",
    label: "Resultado",
    minWidth: 90,
    sortValue: (r) => r.resultado,
    render: (r) => (
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
          r.resultado === "success" ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
        }`}
      >
        {r.resultado === "success" ? "Éxito" : "Fallo"}
      </span>
    ),
  },
  {
    key: "correlation_id",
    label: "Traza",
    minWidth: 120,
    sortValue: (r) => r.correlation_id,
    render: (r) => (
      <span className="font-mono text-[11px]" title={r.correlation_id}>
        {r.correlation_id.slice(0, 8)}
      </span>
    ),
  },
];

function AuditPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/auditoria" });
  const filters: AuditLogFilters = {
    fromDate: search.from_date ?? isoDay(-6),
    toDate: search.to_date ?? isoDay(0),
    actorId: search.actor,
    actorType: search.actor_type,
    entityType: search.entity_type,
    entityId: search.entity_id,
    action: search.action,
  };
  const logs = useQuery({
    queryKey: ["auditLogs", filters],
    queryFn: () => listAuditLogs(filters),
    retry: false,
  });
  const set = (patch: Partial<AuditLogFilters>) =>
    void navigate({
      search: (prev) => {
        const next = {
          ...prev,
          ...(patch.fromDate ? { from_date: patch.fromDate } : {}),
          ...(patch.toDate ? { to_date: patch.toDate } : {}),
          ...(patch.actorId !== undefined ? { actor: patch.actorId || undefined } : {}),
          ...(patch.actorType !== undefined ? { actor_type: patch.actorType || undefined } : {}),
          ...(patch.entityType !== undefined ? { entity_type: patch.entityType || undefined } : {}),
          ...(patch.entityId !== undefined ? { entity_id: patch.entityId || undefined } : {}),
          ...(patch.action !== undefined ? { action: patch.action || undefined } : {}),
        };
        return next;
      },
    });
  const field = "h-9 w-[160px] text-sm";

  return (
    <DashboardLayout>
      <div className="px-8 py-3">
        <PageHeader title="Auditoría" />
        <FilterBar
          activeCount={
            [
              filters.actorId,
              filters.actorType,
              filters.entityType,
              filters.entityId,
              filters.action,
            ].filter((v) => v?.trim()).length
          }
          onClear={() =>
            void navigate({
              search: (prev) => ({
                actor: undefined,
                actor_type: undefined,
                entity_type: undefined,
                entity_id: undefined,
                action: undefined,
                from_date: prev.from_date,
                to_date: prev.to_date,
              }),
            })
          }
        >
          <Input
            type="date"
            aria-label="Desde"
            className={field}
            value={filters.fromDate}
            onChange={(e) => e.target.value && set({ fromDate: e.target.value })}
          />
          <Input
            type="date"
            aria-label="Hasta"
            className={field}
            value={filters.toDate}
            onChange={(e) => e.target.value && set({ toDate: e.target.value })}
          />
          <Input
            aria-label="Usuario"
            placeholder="Usuario"
            className={field}
            value={filters.actorId ?? ""}
            onChange={(e) => set({ actorId: e.target.value })}
          />
          <Input
            aria-label="Rol o tipo de usuario"
            placeholder="Rol / tipo"
            className={field}
            value={filters.actorType ?? ""}
            onChange={(e) => set({ actorType: e.target.value })}
          />
          <Input
            aria-label="Tipo de objeto"
            placeholder="Objeto (ej. watchlist)"
            className="h-9 w-[190px] text-sm"
            value={filters.entityType ?? ""}
            onChange={(e) => set({ entityType: e.target.value })}
          />
          <Input
            aria-label="Alerta o identificador"
            placeholder="Alerta / id del objeto"
            className="h-9 w-[200px] text-sm"
            value={filters.entityId ?? ""}
            onChange={(e) => set({ entityId: e.target.value })}
          />
          <Input
            aria-label="Acción"
            placeholder="Acción"
            className={field}
            value={filters.action ?? ""}
            onChange={(e) => set({ action: e.target.value })}
          />
        </FilterBar>
        <DataTable
          storageKey="auditoria-v1"
          title="Trazas de auditoría"
          itemLabel="registro"
          rows={logs.data ?? []}
          rowKey={(r) => r.log_id}
          columns={columns}
          defaultSort={{ key: "fecha", dir: "desc" }}
          searchPlaceholder="Buscar en lo cargado…"
          isLoading={logs.isLoading}
          error={logs.isError ? "No se pudo cargar la auditoría." : undefined}
          emptyLabel="No hay registros en el rango con esos filtros."
        />
      </div>
    </DashboardLayout>
  );
}
