import type {
  StartTestRunRequest,
  TestRunResponse,
  TestRunResult,
} from "@/lib/api/testing.functions";

export const TEST_RUN_RESULTS: TestRunResult[] = ["success", "failed"];

// "Nuevo intento": the same configuration AND the same sampling as the
// original run. Without sample_size the backend would run every row of the
// dataset (one LLM case per row), not a sample like the original.
export function retryTestRunRequest(run: TestRunResponse): StartTestRunRequest {
  return {
    name: `${run.name} (reintento)`,
    dataset_name: run.dataset_name,
    config: {
      prompt_overrides: run.config.prompt_overrides,
      model_overrides: run.config.model_overrides,
      max_feedback_iterations: run.config.max_feedback_iterations,
      configuration_ref: run.config.configuration_ref ?? undefined,
    },
    ...(run.sample_size != null ? { sample_size: run.sample_size } : {}),
    ...(run.sample_size != null && run.sample_distribution
      ? { sample_distribution: run.sample_distribution }
      : {}),
  };
}

// apiFetch errors read "<path> -> <status>: <body>"; the backend's
// actionable messages (e.g. "indica un tamaño de muestra") are in the JSON
// `detail` string, which is what the user should see.
export function startTestRunErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return "No se pudo lanzar la prueba.";
  const body = error.message.replace(/^[^:]*-> \d+: /, "");
  try {
    const detail = (JSON.parse(body) as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) return detail;
  } catch {
    // Not JSON: fall through to the raw message.
  }
  return error.message;
}
