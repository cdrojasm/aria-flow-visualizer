import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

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
  const [filters, setFilters] = useState<AuditLogFilters>({
    fromDate: isoDay(-6),
    toDate: isoDay(0),
  });
  const logs = useQuery({
    queryKey: ["auditLogs", filters],
    queryFn: () => listAuditLogs(filters),
    retry: false,
  });
  const set = (patch: Partial<AuditLogFilters>) => setFilters((prev) => ({ ...prev, ...patch }));
  const field = "h-[30px] w-[150px] text-[11px]";

  return (
    <DashboardLayout>
      <div className="px-8 py-3">
        <PageHeader title="Auditoría" />
        <FilterBar
          activeCount={
            [filters.actorId, filters.entityType, filters.entityId, filters.action].filter((v) =>
              v?.trim(),
            ).length
          }
          onClear={() => setFilters((p) => ({ fromDate: p.fromDate, toDate: p.toDate }))}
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
            aria-label="Tipo de objeto"
            placeholder="Objeto (ej. watchlist)"
            className="h-[30px] w-[190px] text-[11px]"
            value={filters.entityType ?? ""}
            onChange={(e) => set({ entityType: e.target.value })}
          />
          <Input
            aria-label="Alerta o identificador"
            placeholder="Alerta / id del objeto"
            className="h-[30px] w-[200px] text-[11px]"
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
          compact
        />
      </div>
    </DashboardLayout>
  );
}
