import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{filtro ? `Editar filtro «${filtro.name}»` : "Nuevo filtro"}</DialogTitle>
          <DialogDescription>
            Un filtro corta las alertas por un campo del esquema activo. Es un cambio inmediato y
            auditado: no pasa por versiones de configuración.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex flex-wrap gap-1 text-[11px]" aria-label="Pasos del filtro">
          {FILTRO_STEPS.map((label, index) => (
            <li key={label}>
              <button
                type="button"
                onClick={() =>
                  index <= step || stepValid.slice(0, index).every(Boolean)
                    ? setStep(index)
                    : undefined
                }
                aria-current={index === step ? "step" : undefined}
                className={`rounded-full px-2.5 py-1 ${
                  index === step
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-text-secondary"
                }`}
              >
                {index + 1}. {label}
              </button>
            </li>
          ))}
        </ol>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="text-[12px]">
            Nombre
            <Input
              aria-label="Nombre del filtro"
              value={draft.name}
              maxLength={80}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label className="text-[12px]">
            Descripción
            <Input
              aria-label="Descripción del filtro"
              value={draft.description}
              maxLength={500}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </label>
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
            <select
              aria-label="Campo del esquema"
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-[13px]"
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
                className="rounded-md border border-border p-3"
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
                  className={`rounded-md border px-3 py-1.5 text-[12px] ${
                    draft.kind === kind ? "border-primary bg-primary/10" : "border-input"
                  }`}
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
                        className={`rounded-full border px-2 py-0.5 text-[11px] ${
                          on ? "border-primary bg-primary/10" : "border-input text-text-secondary"
                        }`}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <Input
                    aria-label="Nueva categoría"
                    placeholder="Agregar un valor"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const value = newCategory.trim();
                      if (value && !draft.categories.includes(value))
                        patch({ categories: [...draft.categories, value] });
                      setNewCategory("");
                    }}
                  >
                    Agregar
                  </Button>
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
                    <Input
                      aria-label={`Clave del bucket ${index + 1}`}
                      className="w-28"
                      value={bucket.key}
                      onChange={(e) => setBucket(index, { key: e.target.value })}
                    />
                    <Input
                      aria-label={`Etiqueta del bucket ${index + 1}`}
                      className="w-40"
                      value={bucket.label}
                      onChange={(e) => setBucket(index, { label: e.target.value })}
                    />
                    {draft.kind === "numeric_range" ? (
                      <>
                        <Input
                          aria-label={`Mínimo del bucket ${index + 1}`}
                          className="w-28"
                          inputMode="decimal"
                          value={bucket.min ?? ""}
                          onChange={(e) => setBucket(index, { min: numberOrNull(e.target.value) })}
                        />
                        <Input
                          aria-label={`Máximo del bucket ${index + 1}`}
                          className="w-28"
                          inputMode="decimal"
                          value={bucket.max ?? ""}
                          onChange={(e) => setBucket(index, { max: numberOrNull(e.target.value) })}
                        />
                      </>
                    ) : (
                      <>
                        <Input
                          aria-label={`Hora de inicio del bucket ${index + 1}`}
                          className="w-20"
                          type="number"
                          min={0}
                          max={23}
                          value={bucket.start_hour ?? ""}
                          onChange={(e) =>
                            setBucket(index, { start_hour: numberOrNull(e.target.value) })
                          }
                        />
                        <Input
                          aria-label={`Hora de fin del bucket ${index + 1}`}
                          className="w-20"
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
                      onClick={() =>
                        patch({ buckets: draft.buckets.filter((_, i) => i !== index) })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {draft.buckets.length < MAX_BUCKETS && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      patch({
                        buckets: [
                          ...draft.buckets,
                          { key: `b${draft.buckets.length + 1}`, label: "" },
                        ],
                      })
                    }
                  >
                    <Plus className="h-3 w-3" /> Agregar bucket
                  </Button>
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
              <div className="rounded-md border border-border p-3">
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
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
                </Button>
              )}
            </div>
            <p className="text-[12px] text-text-secondary">
              Las etiquetas se ven en tableros y tablas en lugar de los códigos (p. ej. GL → Banca
              en línea). Cambiarlas no altera los datos ya contados.
            </p>
            {labelKeys(draft).map((key) => (
              <label key={key} className="flex items-center gap-2 text-[12px]">
                <span className="w-32 shrink-0 truncate font-mono">{key}</span>
                <Input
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
              <label key={surface} className="flex items-center gap-2 text-[13px]">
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
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={draft.active}
                onChange={(e) => patch({ active: e.target.checked })}
              />
              Activo
            </label>
            <div className="flex gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-[12px]">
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

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
              Anterior
            </Button>
          )}
          {step < FILTRO_STEPS.length - 1 ? (
            <Button type="button" disabled={!stepValid[step]} onClick={() => setStep(step + 1)}>
              Siguiente
            </Button>
          ) : (
            <Button
              type="button"
              disabled={errors.length > 0 || save.isPending}
              onClick={() => save.mutate()}
            >
              {filtro ? "Guardar filtro" : "Crear filtro"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
