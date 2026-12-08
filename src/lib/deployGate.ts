import type { TestRunResponse } from "@/lib/api/testing.functions";

// Mirrors the backend deploy gate (HasFinishedConfigurationTestUseCase):
// only a finished test run of this exact configuration version unlocks
// its deploy. SUCCEEDED is being renamed COMPLETED; accept both. CANCELLED,
// FAILED, RUNNING and PENDING never count, nor do runs of other versions.
const FINISHED_STATUSES = new Set(["SUCCEEDED", "COMPLETED"]);

export function isFinishedTestRun(run: Pick<TestRunResponse, "status" | "total">): boolean {
  return run.total > 0 && FINISHED_STATUSES.has(String(run.status));
}

export function hasFinishedTestFor(
  runs: readonly Pick<TestRunResponse, "status" | "total" | "config">[] | undefined,
  configurationId: string,
  version: number,
): boolean {
  return (runs ?? []).some(
    (run) =>
      run.config?.configuration_ref?.configuration_id === configurationId &&
      run.config.configuration_ref.version === version &&
      isFinishedTestRun(run),
  );
}

export const DEPLOY_GATE_MESSAGE =
  "Corre un test de esta versión en Testing y espera a que termine antes de desplegarla";
