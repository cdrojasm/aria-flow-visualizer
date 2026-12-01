import { apiFetch } from "./client";
import type {
  MatureSampleOperation,
  MatureSamplePreview,
  MatureSamplerSchemaConfiguration,
} from "./assistantOptimizerSettings.functions";

// Per-dataset mature sampler (backend: dataset_sampler_router.py). A config
// belongs to one dataset and replaces the global sampler settings for it;
// the same config can be applied to several datasets in one call.

export type DatasetSamplerMapping = MatureSamplerSchemaConfiguration["mapping"];

export type DatasetSamplerConfigBody = {
  enabled: boolean;
  period_days: number;
  period_trigger_interval_days: number;
  cooldown_days: number;
  strata: string[];
  minimum_per_stratum: number;
  fraud_oversampling_ratio: number;
  train_proportion: number;
  validation_proportion: number;
  test_proportion: number;
  error_margin_pct: number;
  confidence_pct: number;
  seed_policy: "fixed_per_sample" | "random_per_sample";
  max_retained_samples: number;
  compatible_schema_versions: string[];
  // null = use the global schema mapping.
  mapping: DatasetSamplerMapping | null;
};

export type DatasetSamplerLastRun = {
  snapshot_id: string | null;
  completed_at: string | null;
  period_start: string | null;
  period_end: string | null;
  matured_alert_count: number;
  partition_counts: Record<string, number>;
  strata_counts: Record<string, number>;
  dataset_refs: Record<string, string>;
  trigger: string | null;
};

export type DatasetSamplerConfig = DatasetSamplerConfigBody & {
  dataset_name: string;
  configured: boolean;
  updated_at: string | null;
  updated_by: string;
  last_run: DatasetSamplerLastRun | null;
};

export type DatasetSamplerOptions = {
  strata_fields: string[];
  schema_configuration: MatureSamplerSchemaConfiguration;
};

export const DEFAULT_DATASET_SAMPLER_CONFIG: DatasetSamplerConfigBody = {
  enabled: false,
  period_days: 30,
  period_trigger_interval_days: 7,
  cooldown_days: 7,
  strata: [],
  minimum_per_stratum: 100,
  fraud_oversampling_ratio: 1,
  train_proportion: 0.6,
  validation_proportion: 0.2,
  test_proportion: 0.2,
  error_margin_pct: 5,
  confidence_pct: 95,
  seed_policy: "fixed_per_sample",
  max_retained_samples: 12,
  compatible_schema_versions: [],
  mapping: null,
};

export function configToBody(config: DatasetSamplerConfig): DatasetSamplerConfigBody {
  return {
    enabled: config.enabled,
    period_days: config.period_days,
    period_trigger_interval_days: config.period_trigger_interval_days,
    cooldown_days: config.cooldown_days,
    strata: config.strata,
    minimum_per_stratum: config.minimum_per_stratum,
    fraud_oversampling_ratio: config.fraud_oversampling_ratio,
    train_proportion: config.train_proportion,
    validation_proportion: config.validation_proportion,
    test_proportion: config.test_proportion,
    error_margin_pct: config.error_margin_pct,
    confidence_pct: config.confidence_pct,
    seed_policy: config.seed_policy,
    max_retained_samples: config.max_retained_samples,
    compatible_schema_versions: config.compatible_schema_versions,
    mapping: config.mapping,
  };
}

const BASE = "/api/v0/datasets";

export function listDatasetSamplerConfigs(): Promise<DatasetSamplerConfig[]> {
  return apiFetch(`${BASE}/sampler-configs`);
}

export function getDatasetSamplerConfig({
  data,
}: {
  data: { name: string };
}): Promise<DatasetSamplerConfig> {
  return apiFetch(`${BASE}/${encodeURIComponent(data.name)}/sampler`);
}

export function getDatasetSamplerOptions({
  data,
}: {
  data: { schemaVersions: string[] };
}): Promise<DatasetSamplerOptions> {
  const query = new URLSearchParams();
  data.schemaVersions.forEach((version) => query.append("schema_versions", version));
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return apiFetch(`${BASE}/sampler-options${suffix}`);
}

export function saveDatasetSamplerConfigs({
  data,
}: {
  data: { datasetNames: string[]; config: DatasetSamplerConfigBody };
}): Promise<DatasetSamplerConfig[]> {
  return apiFetch(`${BASE}/sampler-configs`, {
    method: "PUT",
    body: JSON.stringify({ dataset_names: data.datasetNames, config: data.config }),
  });
}

export function deleteDatasetSamplerConfig({ data }: { data: { name: string } }): Promise<void> {
  return apiFetch(`${BASE}/${encodeURIComponent(data.name)}/sampler`, { method: "DELETE" });
}

export function previewDatasetSampler({
  data,
}: {
  data: { name: string; config: DatasetSamplerConfigBody | null };
}): Promise<MatureSamplePreview> {
  return apiFetch(`${BASE}/${encodeURIComponent(data.name)}/sampler/preview`, {
    method: "POST",
    body: JSON.stringify({ config: data.config }),
  });
}

export function runDatasetSampler({
  data,
}: {
  data: { name: string };
}): Promise<MatureSampleOperation> {
  return apiFetch(`${BASE}/${encodeURIComponent(data.name)}/sampler/run`, { method: "POST" });
}
