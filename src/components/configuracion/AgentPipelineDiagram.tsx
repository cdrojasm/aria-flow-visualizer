import { useRef, type KeyboardEvent } from "react";

import type { AgentSubTab } from "./SegmentAgentSection";

const PIPELINE_STAGES: { key: AgentSubTab; label: string }[] = [
  { key: "deterministic", label: "Determinístico" },
  { key: "profiling", label: "Perfilamiento" },
  { key: "detector", label: "Detector" },
  { key: "detectorAdversarial", label: "Adversarial detector" },
  { key: "classification", label: "Clasificación" },
  { key: "adversarial", label: "Adversarial" },
  { key: "analyst", label: "Analista" },
  { key: "executor", label: "Ejecutor" },
];

export function AgentPipelineDiagram({
  currentStage,
  onStageChange,
  disabled = false,
}: {
  currentStage: AgentSubTab;
  onStageChange: (stage: AgentSubTab) => void;
  disabled?: boolean;
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % PIPELINE_STAGES.length;
    if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + PIPELINE_STAGES.length) % PIPELINE_STAGES.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = PIPELINE_STAGES.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    onStageChange(PIPELINE_STAGES[nextIndex].key);
    buttons.current[nextIndex]?.focus();
  };

  return (
    <nav
      aria-label="Etapas del pipeline del agente"
      className="-mx-1 overflow-x-auto px-1"
      data-testid="agent-pipeline-diagram"
    >
      <ol className="flex min-w-max items-center py-1">
        {PIPELINE_STAGES.map((stage, index) => (
          <li key={stage.key} className="flex items-center">
            {index > 0 && <span aria-hidden="true" className="mx-1 h-px w-3 bg-border sm:w-5" />}
            <button
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              data-testid={`pipeline-stage-${stage.key}`}
              aria-label={`Etapa del pipeline: ${stage.label}`}
              aria-current={currentStage === stage.key ? "step" : undefined}
              aria-disabled={disabled || undefined}
              tabIndex={currentStage === stage.key ? 0 : -1}
              title={disabled ? "El segmento está desactivado" : stage.label}
              onClick={() => onStageChange(stage.key)}
              onKeyDown={(event) => moveFocus(event, index)}
              className={`rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors ${
                currentStage === stage.key
                  ? "border-primary bg-primary text-white shadow-sm"
                  : "border-border bg-card text-text-secondary hover:border-primary/50 hover:text-text-primary"
              } ${disabled ? "opacity-50" : ""}`}
            >
              {stage.label}
              {disabled && <span className="ml-1.5 text-[10px] font-normal">Desactivado</span>}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
