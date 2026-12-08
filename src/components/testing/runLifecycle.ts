import type { TestRunStatus } from "@/lib/api/testing.functions";

// Estados guardados de cancelación/borrado (el resto se deriva de los casos).
export const RUN_LIFECYCLE_STYLE = {
  CANCELLING: "bg-warning/10 text-warning",
  CANCELLED: "bg-surface text-text-secondary",
  DELETING: "bg-surface text-text-secondary",
} satisfies Partial<Record<TestRunStatus, string>>;

export const RUN_LIFECYCLE_LABEL: Partial<Record<TestRunStatus, string>> = {
  CANCELLING: "Cancelando…",
  CANCELLED: "Cancelada",
  DELETING: "Borrando…",
};

export function runStatusLabel(status: TestRunStatus): string {
  return RUN_LIFECYCLE_LABEL[status] ?? status;
}

// Se puede cancelar mientras tenga casos por correr.
export function canCancelRun(status: TestRunStatus): boolean {
  return status === "PENDING" || status === "RUNNING";
}

// Borrar solo con la prueba terminada o cancelada: borrar una en curso
// dejaría casos consumiendo LLM sin seguimiento.
export function canDeleteRun(status: TestRunStatus): boolean {
  return status === "COMPLETED" || status === "FAILED" || status === "CANCELLED";
}

export const CANCEL_RUN_CONSEQUENCE =
  "Detiene la prueba: ningún caso inicia otro paso (no hay más llamadas al LLM) y los casos en cola no se ejecutan. Los casos terminados y sus resultados se conservan. Para quitarla del historial, bórrala después.";

export const DELETE_RUNS_CONSEQUENCE =
  "Borra las pruebas del historial con todos sus casos, alertas de prueba y resultados. Solo aplica a pruebas terminadas o canceladas; el borrado continúa en segundo plano. Esta acción no se puede deshacer.";
