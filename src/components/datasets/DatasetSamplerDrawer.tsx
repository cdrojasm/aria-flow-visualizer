import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { AsyncOperationProgressCard } from "@/components/async/AsyncOperationProgressCard";
import { Field } from "@/components/configuracion/shared/FormControls";
import { ActionButton } from "@/components/ui/DataTable";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SideDrawer } from "@/components/ui/side-drawer";
import { Switch } from "@/components/ui/switch";
import {
  configToBody,
  DEFAULT_DATASET_SAMPLER_CONFIG,
  deleteDatasetSamplerConfig,
  getDatasetSamplerConfig,
  getDatasetSamplerOptions,
  previewDatasetSampler,
  runDatasetSampler,
  saveDatasetSamplerConfigs,
  type DatasetSamplerConfigBody,
  type DatasetSamplerMapping,
} from "@/lib/api/datasetSampler.functions";
import { getDatasets } from "@/lib/api/datasets.functions";

/* ─── Muestreador de datos específico de un dataset ───
   Cada dataset puede tener su propia configuración del muestreador maduro;
   sustituye a los ajustes globales solo para ese dataset. La misma
   configuración se puede aplicar a varios datasets a la vez ("Aplicar a").
   El backend valida contra el esquema de alertas y audita cada cambio. */

type LabelRow = { value: string; label: "fraud" | "no_fraud" };
const EMPTY_MAPPING: DatasetSamplerMapping = {
  initial_mark_field: "",
  initial_marking_date_field: "",
  target_field: "",
  marking_date_field: "",
  label_value_mapping: {},
};
const INPUT = "w-full h-8 rounded-md border border-border px-2 text-[12px] bg-background";

function pct(value: number) {
  return Math.round(value * 1000) / 10;
}

function errorText(error: unknown): string {
  const message = (error as Error)?.message ?? "Error desconocido";
  const json = message.indexOf("{");
  if (json >= 0) {
    try {
      const parsed = JSON.parse(message.slice(json));
      if (typeof parsed.detail === "string") return parsed.detail;
      if (Array.isArray(parsed.detail) && parsed.detail[0]?.msg) return parsed.detail[0].msg;
    } catch {
      /* texto plano */
    }
  }
  return message;
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
}) {
  return (
    <label className="block text-[11px] text-text-secondary" title={hint}>
      {label}
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(event) => onChange(Number(event.target.value))}
        className={`${INPUT} mt-0.5`}
      />
    </label>
  );
}

function FieldSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { field: string; description?: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-[11px] text-text-secondary">
      {label}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="mt-0.5 h-8 text-[12px]">
          <SelectValue placeholder="Selecciona un campo" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.field} value={option.field}>
              {option.field}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

export function DatasetSamplerDrawer({
  datasetName,
  open,
  onClose,
}: {
  datasetName: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<DatasetSamplerConfigBody>(DEFAULT_DATASET_SAMPLER_CONFIG);
  const [targets, setTargets] = useState<string[]>([]);
  const [targetFilter, setTargetFilter] = useState("");
  const [versionsText, setVersionsText] = useState("");
  const [labels, setLabels] = useState<LabelRow[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [operationId, setOperationId] = useState<string | null>(null);

  const configQuery = useQuery({
    queryKey: ["datasetSampler", datasetName],
    enabled: open && !!datasetName,
    queryFn: () => getDatasetSamplerConfig({ data: { name: datasetName! } }),
  });
  const datasetsQuery = useQuery({
    queryKey: ["datasets"],
    enabled: open,
    queryFn: () => getDatasets(),
  });
  const optionsQuery = useQuery({
    queryKey: ["datasetSamplerOptions", draft.compatible_schema_versions],
    enabled: open && !!datasetName,
    queryFn: () =>
      getDatasetSamplerOptions({ data: { schemaVersions: draft.compatible_schema_versions } }),
  });

  useEffect(() => {
    if (!open) {
      setLoadedFor(null);
      return;
    }
    const loaded = configQuery.data;
    if (loaded && loaded.dataset_name === datasetName && loadedFor !== datasetName) {
      const body = configToBody(loaded);
      setDraft(body);
      setVersionsText(body.compatible_schema_versions.join(", "));
      setLabels(
        Object.entries(body.mapping?.label_value_mapping ?? {}).map(([value, label]) => ({
          value,
          label,
        })),
      );
      setTargets(datasetName ? [datasetName] : []);
      setDirty(false);
      setLoadedFor(datasetName);
    }
  }, [open, configQuery.data, datasetName, loadedFor]);

  function patch(change: Partial<DatasetSamplerConfigBody>) {
    setDraft((current) => ({ ...current, ...change }));
    setDirty(true);
  }

  const customMapping = draft.mapping !== null;
  const mapping = draft.mapping ?? EMPTY_MAPPING;
  function patchMapping(change: Partial<DatasetSamplerMapping>) {
    patch({ mapping: { ...mapping, ...change } });
  }
  function updateLabels(next: LabelRow[]) {
    setLabels(next);
    patchMapping({
      label_value_mapping: Object.fromEntries(
        next.filter((row) => row.value.trim()).map((row) => [row.value.trim(), row.label]),
      ),
    });
  }

  const proportionTotal =
    draft.train_proportion + draft.validation_proportion + draft.test_proportion;
  const proportionsValid =
    Math.abs(proportionTotal - 1) < 1e-6 &&
    [draft.train_proportion, draft.validation_proportion, draft.test_proportion].every(
      (value) => value > 0,
    );
  const canSave = targets.length > 0 && proportionsValid;

  const saveMutation = useMutation({
    mutationFn: () => saveDatasetSamplerConfigs({ data: { datasetNames: targets, config: draft } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["datasetSampler"] });
      queryClient.invalidateQueries({ queryKey: ["datasetSamplerConfigs"] });
      setDirty(false);
    },
  });
  const previewMutation = useMutation({
    mutationFn: () => previewDatasetSampler({ data: { name: datasetName!, config: draft } }),
  });
  const runMutation = useMutation({
    mutationFn: () => runDatasetSampler({ data: { name: datasetName! } }),
    onSuccess: (operation) => setOperationId(operation.id),
  });
  const deleteMutation = useMutation({
    mutationFn: () => deleteDatasetSamplerConfig({ data: { name: datasetName! } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["datasetSampler"] });
      await queryClient.invalidateQueries({ queryKey: ["datasetSamplerConfigs"] });
      setLoadedFor(null);
      setDirty(false);
    },
  });

  const otherDatasets = useMemo(
    () =>
      (datasetsQuery.data ?? [])
        .map((dataset) => dataset.name)
        .filter((name) => name !== datasetName)
        .filter((name) => name.toLowerCase().includes(targetFilter.trim().toLowerCase())),
    [datasetsQuery.data, datasetName, targetFilter],
  );

  function close() {
    saveMutation.reset();
    previewMutation.reset();
    runMutation.reset();
    setOperationId(null);
    onClose();
  }

  const config = configQuery.data;
  const lastRun = config?.last_run ?? null;
  const strataOptions = optionsQuery.data?.strata_fields ?? [];
  const schemaOptions = optionsQuery.data?.schema_configuration;
  const preview = previewMutation.data;

  return (
    <SideDrawer
      open={open}
      onOpenChange={(next) => !next && close()}
      size="xl"
      title={<>Muestreador del dataset: {datasetName}</>}
      description="Configuración propia de este dataset; sustituye a los ajustes globales del muestreador solo para él."
      dirty={dirty}
      footer={
        <>
          {config?.configured && (
            <ActionButton
              tone="danger"
              size="md"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              Quitar configuración
            </ActionButton>
          )}
          <ActionButton
            size="md"
            disabled={!config?.configured || dirty || runMutation.isPending || !!operationId}
            title={
              dirty
                ? "Guarda los cambios antes de ejecutar"
                : "Ejecuta el muestreo ahora (en segundo plano)"
            }
            onClick={() => runMutation.mutate()}
          >
            Ejecutar ahora
          </ActionButton>
          <ActionButton size="md" onClick={close}>
            Cerrar
          </ActionButton>
          <ActionButton
            tone="primary"
            size="md"
            disabled={!canSave || saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending
              ? "Guardando…"
              : targets.length > 1
                ? `Guardar en ${targets.length} datasets`
                : "Guardar"}
          </ActionButton>
        </>
      }
    >
      {configQuery.isLoading && <p className="text-[12px] text-text-secondary">Cargando…</p>}
      {configQuery.isError && (
        <p role="alert" className="text-[12px] text-danger">
          {errorText(configQuery.error)}
        </p>
      )}

      <section className="rounded-lg border border-border p-3 space-y-2" aria-label="Estado">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-medium text-text-primary">
              Muestreo {draft.enabled ? "activo" : "en pausa"}
              {!config?.configured && (
                <span className="ml-2 text-[11px] font-normal text-text-secondary">
                  (sin configuración guardada)
                </span>
              )}
            </p>
            <p className="text-[11px] text-text-secondary">
              Activo: corre solo con su intervalo (tarea diaria 4:15) además de "Ejecutar ahora". En
              pausa: se conserva la configuración, no corre sola.
            </p>
          </div>
          <Switch
            aria-label="Muestreo activo"
            checked={draft.enabled}
            onCheckedChange={(enabled) => patch({ enabled })}
          />
        </div>
        <div className="text-[11px] text-text-secondary" aria-label="Última ejecución">
          {lastRun?.completed_at ? (
            <>
              <strong className="text-text-primary">Última ejecución:</strong>{" "}
              {new Date(lastRun.completed_at).toLocaleString("es-CO")} · periodo{" "}
              {lastRun.period_start ?? "—"} → {lastRun.period_end ?? "—"} ·{" "}
              {lastRun.matured_alert_count.toLocaleString("es-CO")} alertas maduras ·{" "}
              {Object.entries(lastRun.partition_counts)
                .map(([name, count]) => `${name}: ${count.toLocaleString("es-CO")}`)
                .join(" · ")}
              {lastRun.dataset_refs.all && (
                <>
                  {" "}
                  · dataset <code>{lastRun.dataset_refs.all}</code>
                </>
              )}
            </>
          ) : (
            "Sin ejecuciones todavía."
          )}
          {config?.updated_by && (
            <span className="block">
              Configurado por {config.updated_by}
              {config.updated_at
                ? ` el ${new Date(config.updated_at).toLocaleString("es-CO")}`
                : ""}
            </span>
          )}
        </div>
        {operationId && (
          <AsyncOperationProgressCard
            operationId={operationId}
            title="Muestreo del dataset"
            onCompleted={() => {
              setOperationId(null);
              queryClient.invalidateQueries({ queryKey: ["datasetSampler"] });
              queryClient.invalidateQueries({ queryKey: ["datasets"] });
            }}
            onFailed={() => setOperationId(null)}
          />
        )}
        {runMutation.isError && (
          <p role="alert" className="text-[12px] text-danger">
            {errorText(runMutation.error)}
          </p>
        )}
      </section>

      <section className="space-y-2" aria-label="Criterios de muestreo">
        <h3 className="text-[13px] font-semibold text-text-primary">Criterios y tamaño</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <NumberField
            label="Ventana (días)"
            value={draft.period_days}
            min={1}
            max={365}
            onChange={(period_days) => patch({ period_days })}
          />
          <NumberField
            label="Cada (días)"
            hint="Intervalo del disparador periódico"
            value={draft.period_trigger_interval_days}
            min={1}
            max={365}
            onChange={(period_trigger_interval_days) => patch({ period_trigger_interval_days })}
          />
          <NumberField
            label="Enfriamiento (días)"
            value={draft.cooldown_days}
            min={0}
            max={365}
            onChange={(cooldown_days) => patch({ cooldown_days })}
          />
          <NumberField
            label="Muestras retenidas"
            value={draft.max_retained_samples}
            min={1}
            max={120}
            onChange={(max_retained_samples) => patch({ max_retained_samples })}
          />
          <NumberField
            label="Margen de error (%)"
            value={draft.error_margin_pct}
            min={0.1}
            max={50}
            step={0.1}
            onChange={(error_margin_pct) => patch({ error_margin_pct })}
          />
          <NumberField
            label="Confianza (%)"
            value={draft.confidence_pct}
            min={50}
            max={99.9}
            step={0.1}
            onChange={(confidence_pct) => patch({ confidence_pct })}
          />
          <NumberField
            label="Mínimo por estrato"
            value={draft.minimum_per_stratum}
            min={1}
            onChange={(minimum_per_stratum) => patch({ minimum_per_stratum })}
          />
          <NumberField
            label="Sobremuestreo de fraude (x)"
            value={draft.fraud_oversampling_ratio}
            min={1}
            max={100}
            step={0.1}
            onChange={(fraud_oversampling_ratio) => patch({ fraud_oversampling_ratio })}
          />
        </div>
        <label className="block text-[11px] text-text-secondary max-w-xs">
          Semilla
          <Select
            value={draft.seed_policy}
            onValueChange={(value) =>
              patch({ seed_policy: value as DatasetSamplerConfigBody["seed_policy"] })
            }
          >
            <SelectTrigger aria-label="Semilla" className="mt-0.5 h-8 text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="fixed_per_sample">Fija por muestra (reproducible)</SelectItem>
              <SelectItem value="random_per_sample">Aleatoria por muestra</SelectItem>
            </SelectContent>
          </Select>
        </label>
      </section>

      <section className="space-y-2" aria-label="Partición">
        <h3 className="text-[13px] font-semibold text-text-primary">Partición</h3>
        <div className="grid grid-cols-3 gap-2">
          <NumberField
            label="Entrenamiento (%)"
            value={pct(draft.train_proportion)}
            min={1}
            max={99}
            onChange={(value) => patch({ train_proportion: value / 100 })}
          />
          <NumberField
            label="Validación (%)"
            value={pct(draft.validation_proportion)}
            min={1}
            max={99}
            onChange={(value) => patch({ validation_proportion: value / 100 })}
          />
          <NumberField
            label="Prueba (%)"
            value={pct(draft.test_proportion)}
            min={1}
            max={99}
            onChange={(value) => patch({ test_proportion: value / 100 })}
          />
        </div>
        {!proportionsValid && (
          <p role="alert" className="text-[11px] text-danger">
            Las proporciones deben sumar 100% (actual: {pct(proportionTotal)}%) y cada una ser mayor
            que 0%.
          </p>
        )}
      </section>

      <section className="space-y-2" aria-label="Estratificación">
        <h3 className="text-[13px] font-semibold text-text-primary">Estratificación y esquema</h3>
        <Field
          label="Versiones de esquema compatibles"
          hint="Números separados por coma. Vacío = solo la versión activa."
        >
          <input
            aria-label="Versiones de esquema compatibles"
            value={versionsText}
            onChange={(event) => {
              setVersionsText(event.target.value);
              patch({
                compatible_schema_versions: event.target.value
                  .split(",")
                  .map((part) => part.trim())
                  .filter(Boolean),
              });
            }}
            className={INPUT}
          />
        </Field>
        <Field
          label="Campos de estratificación"
          hint="Del esquema de alertas compatible; el muestreo conserva la proporción por estrato."
        >
          {strataOptions.length ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5 max-h-32 overflow-auto">
              {strataOptions.map((field) => (
                <label
                  key={field}
                  className="flex items-center gap-2 text-[12px] text-text-secondary"
                >
                  <input
                    type="checkbox"
                    aria-label={`Estrato ${field}`}
                    checked={draft.strata.includes(field)}
                    onChange={(event) =>
                      patch({
                        strata: event.target.checked
                          ? [...draft.strata, field]
                          : draft.strata.filter((item) => item !== field),
                      })
                    }
                  />
                  <span className="truncate">{field}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-text-secondary">
              {optionsQuery.isLoading
                ? "Cargando campos…"
                : "El esquema compatible no tiene campos."}
            </p>
          )}
        </Field>
      </section>

      <section className="space-y-2" aria-label="Mapeo de campos">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-text-primary">
            Mapeo de campos del esquema de alertas
          </h3>
          <label className="flex items-center gap-2 text-[11px] text-text-secondary">
            Mapeo propio
            <Switch
              aria-label="Mapeo propio"
              checked={customMapping}
              onCheckedChange={(checked) => {
                if (checked) {
                  patch({ mapping: schemaOptions?.mapping ?? EMPTY_MAPPING });
                  setLabels(
                    Object.entries(schemaOptions?.mapping.label_value_mapping ?? {}).map(
                      ([value, label]) => ({ value, label }),
                    ),
                  );
                } else {
                  patch({ mapping: null });
                }
              }}
            />
          </label>
        </div>
        {!customMapping ? (
          <p className="text-[11px] text-text-secondary">
            Usa el mapeo global del muestreador (marca inicial, fechas y etiqueta vigente).
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <FieldSelect
                label="Marca inicial"
                value={mapping.initial_mark_field}
                options={schemaOptions?.initial_mark_fields ?? []}
                onChange={(value) => patchMapping({ initial_mark_field: value })}
              />
              <FieldSelect
                label="Fecha de marca inicial"
                value={mapping.initial_marking_date_field}
                options={schemaOptions?.initial_marking_date_fields ?? []}
                onChange={(value) => patchMapping({ initial_marking_date_field: value })}
              />
              <FieldSelect
                label="Etiqueta vigente (objetivo)"
                value={mapping.target_field}
                options={schemaOptions?.target_fields ?? []}
                onChange={(value) => patchMapping({ target_field: value })}
              />
              <FieldSelect
                label="Fecha de última marcación"
                value={mapping.marking_date_field}
                options={schemaOptions?.marking_date_fields ?? []}
                onChange={(value) => patchMapping({ marking_date_field: value })}
              />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] text-text-secondary">
                Valores de la etiqueta vigente y la clase a la que equivalen (deben cubrir fraud y
                no_fraud).
              </p>
              {labels.map((row, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    aria-label={`Valor de etiqueta ${index + 1}`}
                    value={row.value}
                    onChange={(event) =>
                      updateLabels(
                        labels.map((item, i) =>
                          i === index ? { ...item, value: event.target.value } : item,
                        ),
                      )
                    }
                    className={`${INPUT} flex-1`}
                  />
                  <Select
                    value={row.label}
                    onValueChange={(value) =>
                      updateLabels(
                        labels.map((item, i) =>
                          i === index ? { ...item, label: value as LabelRow["label"] } : item,
                        ),
                      )
                    }
                  >
                    <SelectTrigger
                      aria-label={`Clase de etiqueta ${index + 1}`}
                      className="h-8 w-32 text-[12px]"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fraud">fraud</SelectItem>
                      <SelectItem value="no_fraud">no_fraud</SelectItem>
                    </SelectContent>
                  </Select>
                  <ActionButton
                    tone="danger"
                    icon={<Trash2 className="h-3 w-3" />}
                    aria-label={`Quitar valor ${index + 1}`}
                    onClick={() => updateLabels(labels.filter((_, i) => i !== index))}
                  >
                    Quitar
                  </ActionButton>
                </div>
              ))}
              <ActionButton
                icon={<Plus className="h-3 w-3" />}
                onClick={() => updateLabels([...labels, { value: "", label: "fraud" }])}
              >
                Agregar valor
              </ActionButton>
            </div>
          </>
        )}
      </section>

      <section className="space-y-2" aria-label="Aplicar a">
        <h3 className="text-[13px] font-semibold text-text-primary">Aplicar a</h3>
        <p className="text-[11px] text-text-secondary">
          Al guardar, esta misma configuración se copia a cada dataset marcado (cada uno la conserva
          de forma independiente).
        </p>
        <label className="flex items-center gap-2 text-[12px] text-text-primary">
          <input type="checkbox" checked disabled aria-label={`Dataset ${datasetName}`} />
          <span className="truncate font-medium">{datasetName}</span>
        </label>
        <input
          aria-label="Filtrar datasets"
          placeholder="Filtrar otros datasets…"
          value={targetFilter}
          onChange={(event) => setTargetFilter(event.target.value)}
          className={INPUT}
        />
        <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-auto">
          {otherDatasets.map((name) => (
            <label key={name} className="flex items-center gap-2 text-[12px] text-text-secondary">
              <input
                type="checkbox"
                aria-label={`Aplicar a ${name}`}
                checked={targets.includes(name)}
                onChange={(event) => {
                  setTargets((current) =>
                    event.target.checked ? [...current, name] : current.filter((n) => n !== name),
                  );
                  setDirty(true);
                }}
              />
              <span className="truncate">{name}</span>
            </label>
          ))}
          {otherDatasets.length === 0 && (
            <p className="text-[12px] text-text-secondary col-span-2">Sin otros datasets.</p>
          )}
        </div>
      </section>

      <section
        aria-label="Vista previa del muestreo"
        className="rounded-lg border border-border p-3 space-y-2"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-text-primary">Vista previa</h3>
          <ActionButton
            size="md"
            icon={
              previewMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : undefined
            }
            disabled={previewMutation.isPending || !proportionsValid}
            onClick={() => previewMutation.mutate()}
          >
            Calcular vista previa
          </ActionButton>
        </div>
        <p className="text-[11px] text-text-secondary">
          Usa los valores del formulario aunque no estén guardados; no crea ningún dataset.
        </p>
        {previewMutation.isError && (
          <p role="alert" className="text-[12px] text-danger">
            {errorText(previewMutation.error)}
          </p>
        )}
        {preview && (
          <div className="space-y-1.5 text-[12px]">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded bg-surface px-3 py-2">
                Alertas elegibles
                <strong className="float-right font-mono">
                  {preview.eligible_alerts.toLocaleString("es-CO")}
                </strong>
              </div>
              <div className="rounded bg-surface px-3 py-2">
                Tamaño estimado
                <strong className="float-right font-mono">
                  {preview.estimated_sample_size.toLocaleString("es-CO")}
                </strong>
              </div>
              <div className="rounded bg-surface px-3 py-2">
                Disparadores
                <strong className="float-right">
                  {preview.active_triggers.length ? preview.active_triggers.join(", ") : "ninguno"}
                </strong>
              </div>
            </div>
            <div className="max-h-32 overflow-auto rounded border border-border">
              <table className="w-full text-[11px]">
                <thead className="bg-surface text-text-secondary">
                  <tr>
                    <th className="px-2 py-1 text-left font-medium">Estrato</th>
                    <th className="px-2 py-1 text-right font-medium">Alertas</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(preview.counts_by_stratum).map(([stratum, count]) => (
                    <tr key={stratum} className="border-t border-border">
                      <td className="px-2 py-1">{stratum}</td>
                      <td className="px-2 py-1 text-right font-mono">
                        {count.toLocaleString("es-CO")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {saveMutation.isError && (
        <p role="alert" className="text-[12px] text-danger">
          {errorText(saveMutation.error)}
        </p>
      )}
      {deleteMutation.isError && (
        <p role="alert" className="text-[12px] text-danger">
          {errorText(deleteMutation.error)}
        </p>
      )}
      {saveMutation.isSuccess && !dirty && (
        <p role="status" className="text-[12px] text-text-secondary">
          Configuración guardada en {saveMutation.data.length} dataset
          {saveMutation.data.length === 1 ? "" : "s"}.
        </p>
      )}
    </SideDrawer>
  );
}
