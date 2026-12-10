import { apiFetch } from "./client";

// One row of GET /audit-logs (manager only). Field names are the stored
// Spanish ones; HTTP entries carry the route template, not the record id.
export type ApiAuditLogEntry = {
  /** Readable before/after, only for changes that record it. */
  cambios?: { campo: string; antes: unknown; despues: unknown }[] | null;
  log_id: string;
  fecha: string;
  actor_type: string;
  actor_id: string;
  worker_name?: string | null;
  accion: string;
  entidad_tipo: string;
  entidad_id?: string | null;
  correlation_id: string;
  resultado: string;
};

export type AuditLogFilters = {
  fromDate: string;
  toDate: string;
  actorId?: string;
  actorType?: string;
  entityType?: string;
  entityId?: string;
  action?: string;
  limit?: number;
};

export function listAuditLogs(filters: AuditLogFilters): Promise<ApiAuditLogEntry[]> {
  const params = new URLSearchParams({
    from_date: filters.fromDate,
    to_date: filters.toDate,
    limit: String(filters.limit ?? 1000),
  });
  if (filters.actorId?.trim()) params.set("actor_id", filters.actorId.trim());
  if (filters.actorType?.trim()) params.set("actor_type", filters.actorType.trim());
  if (filters.entityType?.trim()) params.set("entity_type", filters.entityType.trim());
  if (filters.entityId?.trim()) params.set("entity_id", filters.entityId.trim());
  if (filters.action?.trim()) params.set("action", filters.action.trim());
  return apiFetch(`/api/v0/audit-logs?${params.toString()}`);
}
