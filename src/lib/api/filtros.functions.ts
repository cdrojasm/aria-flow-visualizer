// Filtros: cortes de alertas sobre un campo del esquema (backend
// docs/FILTROS.md). Cambio inmediato y auditado: no pasa por versiones de
// configuración. Se guardan solo buckets, nunca el valor crudo.
import { apiFetch } from "./client";

export type FiltroKind = "category" | "numeric_range" | "hour_band" | "boolean";
export type FiltroSurface = "dashboard" | "monitor" | "history" | "queue";

export const FILTRO_OTHER = "__other__";
export const FILTRO_UNKNOWN = "unknown";

export type FiltroBucket = {
  key: string;
  label: string;
  min?: number | null;
  max?: number | null;
  start_hour?: number | null;
  end_hour?: number | null;
};

export type FiltroBinding = {
  field_id: string;
  field_name: string;
  field_type: string;
  data_source: string;
  field_ds_loc: string;
  schema_version: number;
  /** System roles of the field when bound (e.g. "channel"). */
  roles?: string[];
};

export type Filtro = {
  id: string;
  name: string;
  description: string;
  binding: FiltroBinding;
  kind: FiltroKind;
  buckets: FiltroBucket[];
  categories: string[];
  labels: Record<string, string>;
  label_source: "manual" | "segments";
  surfaces: FiltroSurface[];
  status: "active" | "inactive";
  bucketing_revision: number;
  counting_since: string | null;
  created_by: string;
  created_at: string | null;
  updated_by: string;
  updated_at: string | null;
  /** Every stored value in display order, labelled (incl. Otros / Sin dato). */
  options: { key: string; label: string }[];
};

export type SaveFiltroBody = {
  name: string;
  description: string;
  field_id: string;
  kind: FiltroKind;
  buckets: FiltroBucket[];
  categories: string[];
  labels: Record<string, string>;
  label_source: "manual" | "segments";
  surfaces: FiltroSurface[];
  active: boolean;
};

export type FiltroFieldOption = {
  field_id: string;
  field: string;
  field_name: string;
  type: string;
  schema_version: number;
  kinds: FiltroKind[];
  reason: string | null;
};

export type FiltroPreviewBody = {
  field_id: string;
  kind?: FiltroKind | null;
  buckets?: FiltroBucket[];
  categories?: string[];
  days?: number;
};

export type FiltroPreview = {
  field_id: string;
  field: string;
  type: string;
  alerts_examined: number;
  present: number;
  top_values: { value: string; count: number }[];
  numeric_min: number | null;
  numeric_max: number | null;
  hour_histogram: number[];
  buckets: { key: string; count: number }[];
};

export const FILTRO_KIND_LABELS: Record<FiltroKind, string> = {
  category: "Categoría",
  numeric_range: "Rango numérico",
  hour_band: "Franja horaria",
  boolean: "Sí / No",
};

export const FILTRO_SURFACE_LABELS: Record<FiltroSurface, string> = {
  dashboard: "Dashboard",
  monitor: "Monitor",
  history: "Histórico de fraude",
  queue: "En proceso",
};

export function listFiltros(surface?: FiltroSurface): Promise<Filtro[]> {
  const query = surface ? `?surface=${encodeURIComponent(surface)}` : "";
  return apiFetch(`/api/v0/filtros${query}`);
}

export function createFiltro(body: SaveFiltroBody): Promise<Filtro> {
  return apiFetch("/api/v0/filtros", { method: "POST", body: JSON.stringify(body) });
}

export function updateFiltro(id: string, body: SaveFiltroBody): Promise<Filtro> {
  return apiFetch(`/api/v0/filtros/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function setFiltroActive(id: string, active: boolean): Promise<Filtro> {
  return apiFetch(
    `/api/v0/filtros/${encodeURIComponent(id)}/${active ? "activate" : "deactivate"}`,
    { method: "POST" },
  );
}

export function listFiltroFields(): Promise<FiltroFieldOption[]> {
  return apiFetch("/api/v0/filtros/fields");
}

export function previewFiltro(body: FiltroPreviewBody): Promise<FiltroPreview> {
  return apiFetch("/api/v0/filtros/preview", { method: "POST", body: JSON.stringify(body) });
}

export function backfillFiltro(
  id: string,
  body: { from_day: string; to_day: string },
): Promise<{ filtro_id: string; async_operation_id: string }> {
  return apiFetch(`/api/v0/filtros/${encodeURIComponent(id)}/backfill`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Label of a stored bucket, falling back to the key. */
export function filtroLabel(filtro: Filtro | undefined, key: string): string {
  return filtro?.options.find((option) => option.key === key)?.label ?? key;
}

// --- URL state ------------------------------------------------------------------
// `?filtro=<id>:<bucket>` (repeatable), the same shape the API accepts.

export type FiltroSelection = Record<string, string[]>;

export function parseFiltroParam(values: string[] | string | undefined | null): FiltroSelection {
  const list = Array.isArray(values) ? values : values ? [values] : [];
  const selection: FiltroSelection = {};
  for (const raw of list) {
    const index = String(raw).indexOf(":");
    if (index <= 0) continue;
    const id = raw.slice(0, index);
    const bucket = raw.slice(index + 1);
    if (!bucket) continue;
    const buckets = (selection[id] ??= []);
    if (!buckets.includes(bucket)) buckets.push(bucket);
  }
  return selection;
}

export function filtroParamValues(selection: FiltroSelection): string[] {
  return Object.entries(selection).flatMap(([id, buckets]) =>
    buckets.map((bucket) => `${id}:${bucket}`),
  );
}

export function readFiltroSelectionFromUrl(): FiltroSelection {
  if (typeof window === "undefined") return {};
  return parseFiltroParam(new URLSearchParams(window.location.search).getAll("filtro"));
}

export function writeFiltroSelectionToUrl(selection: FiltroSelection): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.delete("filtro");
  for (const value of filtroParamValues(selection)) url.searchParams.append("filtro", value);
  window.history.replaceState(window.history.state, "", url.toString());
}
