// Pure editor model of a filtro (no React): draft shape, validation in
// Spanish mirroring the backend (docs/FILTROS.md §2) and the request body.
import type {
  Filtro,
  FiltroBucket,
  FiltroKind,
  FiltroSurface,
  SaveFiltroBody,
} from "@/lib/api/filtros.functions";

export const MAX_BUCKETS = 12;
export const MAX_CATEGORIES = 20;

export type FiltroDraft = {
  name: string;
  description: string;
  fieldId: string;
  kind: FiltroKind | null;
  buckets: FiltroBucket[];
  categories: string[];
  labels: Record<string, string>;
  labelSource: "manual" | "segments";
  surfaces: FiltroSurface[];
  active: boolean;
};

export const EMPTY_DRAFT: FiltroDraft = {
  name: "",
  description: "",
  fieldId: "",
  kind: null,
  buckets: [],
  categories: [],
  labels: {},
  labelSource: "manual",
  surfaces: [],
  active: true,
};

export function draftFromFiltro(filtro: Filtro): FiltroDraft {
  return {
    name: filtro.name,
    description: filtro.description,
    fieldId: filtro.binding.field_id,
    kind: filtro.kind,
    buckets: filtro.buckets.map((b) => ({ ...b })),
    categories: [...filtro.categories],
    labels: { ...filtro.labels },
    labelSource: filtro.label_source,
    surfaces: [...filtro.surfaces],
    active: filtro.status === "active",
  };
}

/** Sensible first buckets for a kind (the user edits them). */
export function defaultBuckets(
  kind: FiltroKind,
  numeric?: { min: number | null; max: number | null },
): FiltroBucket[] {
  if (kind === "hour_band")
    return [
      { key: "madrugada", label: "Madrugada (0-6)", start_hour: 0, end_hour: 6 },
      { key: "dia", label: "Día (6-18)", start_hour: 6, end_hour: 18 },
      { key: "noche", label: "Noche (18-24)", start_hour: 18, end_hour: 24 },
    ];
  if (kind === "numeric_range") {
    const top = numeric?.max && numeric.max > 0 ? numeric.max : 1_000_000;
    const cut = Math.max(1, Math.round(top / 3));
    return [
      { key: "bajo", label: "Bajo", min: null, max: cut },
      { key: "medio", label: "Medio", min: cut, max: cut * 2 },
      { key: "alto", label: "Alto", min: cut * 2, max: null },
    ];
  }
  return [];
}

const KEY = /^[A-Za-z0-9_.:-]{1,40}$/;

export function validateDraft(draft: FiltroDraft): string[] {
  const errors: string[] = [];
  if (!draft.name.trim()) errors.push("Ponle un nombre al filtro.");
  if (!draft.fieldId) errors.push("Elige un campo del esquema activo.");
  if (!draft.kind) errors.push("Elige el tipo de filtro.");
  if (draft.active && draft.surfaces.length === 0)
    errors.push("Elige al menos una vista donde se muestre el filtro.");
  if (draft.kind === "category") {
    const values = draft.categories.map((c) => c.trim());
    if (!values.length) errors.push("Elige al menos una categoría; el resto se agrupa en «Otros».");
    if (values.length > MAX_CATEGORIES)
      errors.push(`Como máximo ${MAX_CATEGORIES} categorías; el resto se agrupa en «Otros».`);
    if (new Set(values).size !== values.length || values.some((v) => !v))
      errors.push("Las categorías deben ser únicas y no vacías.");
  }
  if (draft.kind === "numeric_range" || draft.kind === "hour_band") {
    if (!draft.buckets.length) errors.push("Define al menos un bucket.");
    if (draft.buckets.length > MAX_BUCKETS) errors.push(`Como máximo ${MAX_BUCKETS} buckets.`);
    const keys = draft.buckets.map((b) => b.key);
    if (keys.some((k) => !KEY.test(k) || k === "unknown" || k === "__other__"))
      errors.push("Cada bucket necesita una clave corta (letras, números, _ - . :).");
    if (new Set(keys).size !== keys.length) errors.push("Las claves de los buckets se repiten.");
  }
  if (draft.kind === "numeric_range") {
    const sorted = [...draft.buckets].sort((a, b) => (a.min ?? -Infinity) - (b.min ?? -Infinity));
    let previous: number | null = null;
    for (const bucket of sorted) {
      const low = bucket.min ?? -Infinity;
      const high = bucket.max ?? Infinity;
      if (!(low < high)) {
        errors.push(`El rango «${bucket.label || bucket.key}» necesita mínimo < máximo.`);
        break;
      }
      if (previous !== null && low < previous) {
        errors.push("Los rangos se solapan: cada valor debe caer en un solo rango.");
        break;
      }
      previous = high;
    }
  }
  if (draft.kind === "hour_band") {
    const covered = new Set<number>();
    for (const bucket of draft.buckets) {
      const start = bucket.start_hour ?? -1;
      const end = bucket.end_hour ?? -1;
      if (start < 0 || start > 23 || end < 0 || end > 24) {
        errors.push(`La franja «${bucket.label || bucket.key}» necesita horas entre 0 y 24.`);
        break;
      }
      const hours = hoursOf(start, end % 24);
      if (hours.some((h) => covered.has(h))) {
        errors.push("Las franjas horarias se solapan: cada hora debe caer en una sola.");
        break;
      }
      hours.forEach((h) => covered.add(h));
    }
  }
  return errors;
}

export function hoursOf(start: number, end: number): number[] {
  if (start === end) return Array.from({ length: 24 }, (_, h) => h);
  const hours: number[] = [];
  for (let h = 0; h < 24; h++) {
    if (start < end ? h >= start && h < end : h >= start || h < end) hours.push(h);
  }
  return hours;
}

export function toBody(draft: FiltroDraft): SaveFiltroBody {
  return {
    name: draft.name.trim(),
    description: draft.description.trim(),
    field_id: draft.fieldId,
    kind: draft.kind ?? "category",
    buckets: draft.kind === "numeric_range" || draft.kind === "hour_band" ? draft.buckets : [],
    categories: draft.kind === "category" ? draft.categories.map((c) => c.trim()) : [],
    labels: Object.fromEntries(
      Object.entries(draft.labels).filter(([, label]) => label && label.trim()),
    ),
    label_source: draft.labelSource,
    surfaces: draft.surfaces,
    active: draft.active,
  };
}

/** Keys whose label the user can set in step (c). */
export function labelKeys(draft: FiltroDraft): string[] {
  if (draft.kind === "category") return draft.categories;
  if (draft.kind === "boolean") return ["true", "false"];
  return draft.buckets.map((b) => b.key);
}

/** Labels from the Segmentos library: code -> name for the chosen values. */
export function labelsFromSegments(
  keys: string[],
  segments: { code: string; name: string }[],
): Record<string, string> {
  const byCode = new Map(segments.map((s) => [s.code.trim().toUpperCase(), s.name]));
  return Object.fromEntries(
    keys
      .map((key) => [key, byCode.get(key.trim().toUpperCase())] as const)
      .filter((entry): entry is readonly [string, string] => Boolean(entry[1])),
  );
}

/** True when the edit changes how alerts are bucketed (not just labels). */
export function changesBucketing(filtro: Filtro, draft: FiltroDraft): boolean {
  return (
    filtro.binding.field_id !== draft.fieldId ||
    filtro.kind !== draft.kind ||
    JSON.stringify(filtro.categories) !== JSON.stringify(draft.categories.map((c) => c.trim())) ||
    JSON.stringify(
      filtro.buckets.map((b) => [
        b.key,
        b.min ?? null,
        b.max ?? null,
        b.start_hour ?? null,
        b.end_hour ?? null,
      ]),
    ) !==
      JSON.stringify(
        draft.buckets.map((b) => [
          b.key,
          b.min ?? null,
          b.max ?? null,
          b.start_hour ?? null,
          b.end_hour ?? null,
        ]),
      )
  );
}
