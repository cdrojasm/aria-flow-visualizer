import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/configuracion/shared/FormControls";
import { SectionTabs } from "@/components/ui/section-tabs";
import { SideDrawer } from "@/components/ui/side-drawer";
import {
  CHANNEL_LIBRARY_ACTIVE_KEY,
  listChannelLibraryEntries,
} from "@/lib/api/channelLibrary.functions";
import {
  createFiltro,
  FILTRO_KIND_LABELS,
  FILTRO_OTHER,
  FILTRO_SURFACE_LABELS,
  FILTRO_UNKNOWN,
  listFiltroFields,
  previewFiltro,
  updateFiltro,
  type Filtro,
  type FiltroBucket,
  type FiltroKind,
  type FiltroSurface,
} from "@/lib/api/filtros.functions";
import {
  changesBucketing,
  defaultBuckets,
  draftFromFiltro,
  EMPTY_DRAFT,
  labelKeys,
  labelsFromSegments,
  MAX_BUCKETS,
  MAX_CATEGORIES,
  toBody,
  validateDraft,
  type FiltroDraft,
} from "./filtroEditorModel";

export const FILTRO_STEPS = [
  "Campo",
  "Tipo y buckets",
  "Etiquetas",
  "Dónde se muestra",
  "Activar",
] as const;

const SURFACES: FiltroSurface[] = ["dashboard", "monitor", "history", "queue"];

// Same control styles as the other side-drawer forms.
const INPUT =
  "h-9 rounded-md border border-border bg-background px-3 text-[13px] focus:outline-none focus:border-primary";
const SECONDARY_BUTTON =
  "inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-border px-2.5 text-[12px] text-text-secondary hover:text-text-primary disabled:opacity-50";
const GHOST_BUTTON = "rounded-md px-3 py-2 text-[13px] text-text-secondary hover:text-text-primary";
const PRIMARY_BUTTON =
  "rounded-md bg-primary px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50";
const CHOICE_CARD =
  "flex items-center gap-2.5 rounded-lg border border-border p-2.5 text-[13px] text-text-primary has-[:checked]:border-primary/50 has-[:checked]:bg-primary/5";

function toggleClass(on: boolean) {
  return `border transition-colors ${
    on
      ? "border-primary bg-primary text-white"
      : "border-border text-text-secondary hover:text-text-primary"
  }`;
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const match = text.match(/"detail":\s*"([^"]+)"/);
  return match ? match[1] : text;
}

function Bars({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-1" data-testid="filtro-preview-bars">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center gap-2 text-[12px]">
          <span className="w-36 shrink-0 truncate" title={row.label}>
            {row.label}
          </span>
          <span className="h-2 flex-1 rounded bg-muted">
            <span
              className="block h-2 rounded bg-primary"
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </span>
          <span className="w-10 shrink-0 text-right tabular-nums">{row.count}</span>
        </li>
      ))}
    </ul>
  );
}

function numberOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function FiltroEditor({
  open,
  filtro,
  onClose,
}: {
  open: boolean;
  /** null = create. */
  filtro: Filtro | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<FiltroDraft>(EMPTY_DRAFT);
  const [newCategory, setNewCategory] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setNewCategory("");
    setDraft(filtro ? draftFromFiltro(filtro) : EMPTY_DRAFT);
  }, [open, filtro]);

  const fieldsQuery = useQuery({
    queryKey: ["filtros", "fields"],
    queryFn: listFiltroFields,
    enabled: open,
  });
  const fields = fieldsQuery.data ?? [];
  const field = fields.find((f) => f.field_id === draft.fieldId);

  const previewBody = useMemo(
    () => ({
      field_id: draft.fieldId,
      kind: step >= 1 ? draft.kind : null,
      buckets: draft.buckets,
      categories: draft.categories,
    }),
    [draft.fieldId, draft.kind, draft.buckets, draft.categories, step],
  );
  const previewQuery = useQuery({
    queryKey: ["filtros", "preview", previewBody],
    queryFn: () => previewFiltro(previewBody),
    enabled: open && Boolean(draft.fieldId) && Boolean(field?.kinds.length),
    staleTime: 30_000,
    retry: false,
  });
  const preview = previewQuery.data;

  const segmentsQuery = useQuery({
    queryKey: CHANNEL_LIBRARY_ACTIVE_KEY,
    queryFn: () => listChannelLibraryEntries({ data: { activeOnly: true } }),
    enabled: open && step === 2,
  });

  const save = useMutation({
    mutationFn: () =>
      filtro ? updateFiltro(filtro.id, toBody(draft)) : createFiltro(toBody(draft)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["filtros"] });
      void queryClient.invalidateQueries({ queryKey: ["alertSchema", "usage"] });
      onClose();
    },
  });

  const errors = validateDraft(draft);
  const initialDraft = filtro ? draftFromFiltro(filtro) : EMPTY_DRAFT;
  const dirty = newCategory.trim() !== "" || JSON.stringify(draft) !== JSON.stringify(initialDraft);
  const patch = (next: Partial<FiltroDraft>) => setDraft((d) => ({ ...d, ...next }));
  const setBucket = (index: number, next: Partial<FiltroBucket>) =>
    patch({ buckets: draft.buckets.map((b, i) => (i === index ? { ...b, ...next } : b)) });
  const chooseKind = (kind: FiltroKind) =>
    patch({
      kind,
      buckets:
        kind === draft.kind
          ? draft.buckets
          : defaultBuckets(kind, {
              min: preview?.numeric_min ?? null,
              max: preview?.numeric_max ?? null,
            }),
      categories:
        kind === "category" && !draft.categories.length
          ? (preview?.top_values ?? []).slice(0, 8).map((v) => v.value)
          : draft.categories,
    });

  const stepValid = [
    Boolean(draft.fieldId) && Boolean(field?.kinds.length),
    Boolean(draft.kind) && !errors.some((e) => /categor|bucket|rango|franja|solapan/i.test(e)),
    true,
    !draft.active || draft.surfaces.length > 0,
    errors.length === 0,
  ];
  const bucketLabel = (key: string) =>
    draft.labels[key] ||
    draft.buckets.find((b) => b.key === key)?.label ||
    (key === FILTRO_OTHER ? "Otros" : key === FILTRO_UNKNOWN ? "Sin dato" : key);

  return (
    <SideDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
      bare
      dirty={dirty}
      title={filtro ? `Editar filtro «${filtro.name}»` : "Nuevo filtro"}
      description="Un filtro corta las alertas por un campo del esquema activo. Es un cambio inmediato y auditado: no pasa por versiones de configuración."
      footer={
        <>
          <button type="button" onClick={onClose} className={GHOST_BUTTON}>
            Cancelar
          </button>
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="rounded-md border border-border px-3 py-2 text-[13px]"
            >
              Anterior
            </button>
          )}
          {step < FILTRO_STEPS.length - 1 ? (
            <button
              type="button"
              disabled={!stepValid[step]}
              onClick={() => setStep(step + 1)}
              className={PRIMARY_BUTTON}
            >
              Siguiente
            </button>
          ) : (
            <button
              type="button"
              disabled={errors.length > 0 || save.isPending}
              onClick={() => save.mutate()}
              className={PRIMARY_BUTTON}
            >
              {filtro ? "Guardar filtro" : "Crear filtro"}
            </button>
          )}
        </>
      }
    >
      <SectionTabs
        label="Pasos del filtro"
        items={FILTRO_STEPS.map((label, index) => ({
          key: String(index),
          label: `${index + 1}. ${label}`,
        }))}
        value={String(step)}
        onValueChange={(key) => {
          const index = Number(key);
          if (index <= step || stepValid.slice(0, index).every(Boolean)) setStep(index);
        }}
        className="px-4"
      />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nombre">
            <input
              aria-label="Nombre del filtro"
              value={draft.name}
              maxLength={80}
              onChange={(e) => patch({ name: e.target.value })}
              className={`w-full ${INPUT}`}
            />
          </Field>
          <Field label="Descripción">
            <input
              aria-label="Descripción del filtro"
              value={draft.description}
              maxLength={500}
              onChange={(e) => patch({ description: e.target.value })}
              className={`w-full ${INPUT}`}
            />
          </Field>
        </div>

        {step === 0 && (
          <section className="space-y-3" aria-label="Paso: campo">
            {fieldsQuery.isError && (
              <p className="text-[12px] text-danger">No se pudo leer el esquema activo.</p>
            )}
            {!fieldsQuery.isLoading && !fields.length && (
              <p className="text-[12px] text-text-secondary">
                No hay un esquema activo con campos.
              </p>
            )}
            <Field label="Campo del esquema">
              <select
                aria-label="Campo del esquema"
                className={`w-full ${INPUT}`}
                value={draft.fieldId}
                onChange={(e) =>
                  patch({ fieldId: e.target.value, kind: null, buckets: [], categories: [] })
                }
              >
                <option value="">Elige un campo…</option>
                {fields.map((f) => (
                  <option key={f.field_id} value={f.field_id} disabled={!f.kinds.length}>
                    {f.field} · {f.type}
                    {f.reason ? ` — no disponible: ${f.reason}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            {field && (
              <p className="text-[12px] text-text-secondary">
                Campo «{field.field}» ({field.type}) del esquema v{field.schema_version}. El filtro
                queda vinculado a este campo: el esquema no podrá quitarlo, renombrarlo, cambiar su
                tipo ni su ubicación mientras el filtro esté activo.
              </p>
            )}
            {previewQuery.isLoading && draft.fieldId && (
              <p className="text-[12px] text-text-secondary">Leyendo alertas recientes…</p>
            )}
            {preview && (
              <div
                className="rounded-lg border border-border p-3"
                data-testid="filtro-field-sample"
              >
                <p className="mb-2 text-[12px] text-text-secondary">
                  Últimos 7 días: {preview.present} de {preview.alerts_examined} alertas traen el
                  campo.
                </p>
                {preview.top_values.length > 0 && (
                  <Bars
                    rows={preview.top_values
                      .slice(0, 10)
                      .map((v) => ({ label: v.value, count: v.count }))}
                  />
                )}
                {preview.numeric_min !== null && (
                  <p className="text-[12px]">
                    Mínimo {preview.numeric_min.toLocaleString("es-CO")} · máximo{" "}
                    {preview.numeric_max?.toLocaleString("es-CO")}
                  </p>
                )}
                {preview.hour_histogram.some(Boolean) && (
                  <Bars
                    rows={preview.hour_histogram.map((count, hour) => ({
                      label: `${String(hour).padStart(2, "0")} h`,
                      count,
                    }))}
                  />
                )}
              </div>
            )}
          </section>
        )}

        {step === 1 && (
          <section className="space-y-3" aria-label="Tipo y buckets">
            <div className="flex flex-wrap gap-2">
              {(field?.kinds ?? []).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={draft.kind === kind}
                  onClick={() => chooseKind(kind)}
                  className={`rounded-md px-2.5 py-1 text-[12px] ${toggleClass(draft.kind === kind)}`}
                >
                  {FILTRO_KIND_LABELS[kind]}
                </button>
              ))}
            </div>

            {draft.kind === "category" && (
              <div className="space-y-2">
                <p className="text-[12px] text-text-secondary">
                  Elige hasta {MAX_CATEGORIES} valores; los demás se agrupan en «Otros» para que los
                  tableros sigan siendo rápidos.
                </p>
                <div className="flex flex-wrap gap-1">
                  {[
                    ...new Set([
                      ...draft.categories,
                      ...(preview?.top_values ?? []).map((v) => v.value),
                    ]),
                  ].map((value) => {
                    const on = draft.categories.includes(value);
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          patch({
                            categories: on
                              ? draft.categories.filter((c) => c !== value)
                              : [...draft.categories, value],
                          })
                        }
                        className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${toggleClass(on)}`}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    className={`min-w-0 flex-1 ${INPUT}`}
                    aria-label="Nueva categoría"
                    placeholder="Agregar un valor"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                  />
                  <button
                    type="button"
                    className={SECONDARY_BUTTON}
                    onClick={() => {
                      const value = newCategory.trim();
                      if (value && !draft.categories.includes(value))
                        patch({ categories: [...draft.categories, value] });
                      setNewCategory("");
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar
                  </button>
                </div>
              </div>
            )}

            {(draft.kind === "numeric_range" || draft.kind === "hour_band") && (
              <div className="space-y-2">
                <p className="text-[12px] text-text-secondary">
                  {draft.kind === "numeric_range"
                    ? "Rangos [mínimo, máximo): vacío = sin límite. Se guarda solo el rango, nunca el valor exacto."
                    : "Franjas en hora de Bogotá [inicio, fin); una franja 22 → 6 cruza la medianoche."}
                </p>
                {draft.buckets.map((bucket, index) => (
                  <div
                    key={index}
                    className="flex flex-wrap items-center gap-2"
                    data-testid="filtro-bucket-row"
                  >
                    <input
                      aria-label={`Clave del bucket ${index + 1}`}
                      className={`w-28 ${INPUT}`}
                      value={bucket.key}
                      onChange={(e) => setBucket(index, { key: e.target.value })}
                    />
                    <input
                      aria-label={`Etiqueta del bucket ${index + 1}`}
                      className={`w-40 ${INPUT}`}
                      value={bucket.label}
                      onChange={(e) => setBucket(index, { label: e.target.value })}
                    />
                    {draft.kind === "numeric_range" ? (
                      <>
                        <input
                          aria-label={`Mínimo del bucket ${index + 1}`}
                          className={`w-28 ${INPUT}`}
                          inputMode="decimal"
                          value={bucket.min ?? ""}
                          onChange={(e) => setBucket(index, { min: numberOrNull(e.target.value) })}
                        />
                        <input
                          aria-label={`Máximo del bucket ${index + 1}`}
                          className={`w-28 ${INPUT}`}
                          inputMode="decimal"
                          value={bucket.max ?? ""}
                          onChange={(e) => setBucket(index, { max: numberOrNull(e.target.value) })}
                        />
                      </>
                    ) : (
                      <>
                        <input
                          aria-label={`Hora de inicio del bucket ${index + 1}`}
                          className={`w-20 ${INPUT}`}
                          type="number"
                          min={0}
                          max={23}
                          value={bucket.start_hour ?? ""}
                          onChange={(e) =>
                            setBucket(index, { start_hour: numberOrNull(e.target.value) })
                          }
                        />
                        <input
                          aria-label={`Hora de fin del bucket ${index + 1}`}
                          className={`w-20 ${INPUT}`}
                          type="number"
                          min={0}
                          max={24}
                          value={bucket.end_hour ?? ""}
                          onChange={(e) =>
                            setBucket(index, { end_hour: numberOrNull(e.target.value) })
                          }
                        />
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={`Quitar bucket ${index + 1}`}
                      className="rounded p-1.5 text-text-secondary hover:bg-danger/10 hover:text-danger"
                      onClick={() =>
                        patch({ buckets: draft.buckets.filter((_, i) => i !== index) })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {draft.buckets.length < MAX_BUCKETS && (
                  <button
                    type="button"
                    className={SECONDARY_BUTTON}
                    onClick={() =>
                      patch({
                        buckets: [
                          ...draft.buckets,
                          { key: `b${draft.buckets.length + 1}`, label: "" },
                        ],
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar bucket
                  </button>
                )}
              </div>
            )}

            {errors
              .filter((e) => /categor|bucket|rango|franja|solapan/i.test(e))
              .map((e) => (
                <p key={e} className="text-[12px] text-danger">
                  {e}
                </p>
              ))}
            {previewQuery.isError && (
              <p className="text-[12px] text-danger">{errorText(previewQuery.error)}</p>
            )}
            {preview && preview.buckets.length > 0 && (
              <div className="rounded-lg border border-border p-3">
                <p className="mb-2 text-[12px] text-text-secondary">
                  Así caerían las {preview.alerts_examined} alertas más recientes:
                </p>
                <Bars
                  rows={preview.buckets.map((b) => ({ label: bucketLabel(b.key), count: b.count }))}
                />
              </div>
            )}
          </section>
        )}

        {step === 2 && (
          <section className="space-y-3" aria-label="Etiquetas">
            <div className="flex flex-wrap items-center gap-3 text-[12px]">
              <label className="flex items-center gap-1">
                <input
                  type="radio"
                  name="label-source"
                  checked={draft.labelSource === "manual"}
                  onChange={() => patch({ labelSource: "manual" })}
                />
                Manuales
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="radio"
                  name="label-source"
                  checked={draft.labelSource === "segments"}
                  onChange={() => patch({ labelSource: "segments" })}
                />
                Desde la biblioteca de Segmentos
              </label>
              {draft.labelSource === "segments" && (
                <button
                  type="button"
                  className={SECONDARY_BUTTON}
                  disabled={!segmentsQuery.data}
                  onClick={() =>
                    patch({
                      labels: {
                        ...draft.labels,
                        ...labelsFromSegments(labelKeys(draft), segmentsQuery.data ?? []),
                      },
                    })
                  }
                >
                  Tomar nombres de Segmentos
                </button>
              )}
            </div>
            <p className="text-[12px] text-text-secondary">
              Las etiquetas se ven en tableros y tablas en lugar de los códigos (p. ej. GL → Banca
              en línea). Cambiarlas no altera los datos ya contados.
            </p>
            {labelKeys(draft).map((key) => (
              <label key={key} className="flex items-center gap-2 text-[12px]">
                <span className="w-32 shrink-0 truncate font-mono">{key}</span>
                <input
                  className={`min-w-0 flex-1 ${INPUT}`}
                  aria-label={`Etiqueta de ${key}`}
                  value={draft.labels[key] ?? ""}
                  placeholder={bucketLabel(key)}
                  maxLength={80}
                  onChange={(e) => patch({ labels: { ...draft.labels, [key]: e.target.value } })}
                />
              </label>
            ))}
          </section>
        )}

        {step === 3 && (
          <section className="space-y-2" aria-label="Dónde se muestra">
            {SURFACES.map((surface) => (
              <label key={surface} className={CHOICE_CARD}>
                <input
                  type="checkbox"
                  checked={draft.surfaces.includes(surface)}
                  onChange={(e) =>
                    patch({
                      surfaces: e.target.checked
                        ? [...draft.surfaces, surface]
                        : draft.surfaces.filter((s) => s !== surface),
                    })
                  }
                />
                {FILTRO_SURFACE_LABELS[surface]}
              </label>
            ))}
            <p className="text-[12px] text-text-secondary">
              En Dashboard y Monitor se corta por un filtro a la vez; en el Histórico se pueden
              combinar varios.
            </p>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-3" aria-label="Activar">
            <label className={CHOICE_CARD}>
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(e) => patch({ active: e.target.checked })}
              />
              Activo
            </label>
            <div className="flex gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-[12px]">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                {filtro && changesBucketing(filtro, draft)
                  ? "Cambias cómo se agrupan las alertas: las ya contadas conservan su bucket y las nuevas usan el nuevo. Un rango de fechas que cruce el cambio mezcla ambas definiciones."
                  : "El filtro cuenta las alertas desde que se activa. Para ver el pasado, recalcula su histórico desde la tabla de filtros."}
              </p>
            </div>
            {errors.map((e) => (
              <p key={e} className="text-[12px] text-danger">
                {e}
              </p>
            ))}
            {save.isError && (
              <p className="text-[12px] text-danger" role="alert">
                {errorText(save.error)}
              </p>
            )}
          </section>
        )}
      </div>
    </SideDrawer>
  );
}
