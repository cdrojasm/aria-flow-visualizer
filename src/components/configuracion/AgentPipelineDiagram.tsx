type Stage = {
  name: string;
  does: string;
  /** Where the flow can go instead of the next box. */
  branch?: string;
};

const PIPELINE_STAGES: Stage[] = [
  {
    name: "Determinístico",
    does: "Aplica reglas fijas antes de usar modelos.",
    branch: "Si una regla coincide, salta directo al Ejecutor.",
  },
  { name: "Perfilamiento", does: "Resume al cliente y su comportamiento." },
  { name: "Detector", does: "Decide si la alerta amerita investigación." },
  {
    name: "Adversarial detector",
    does: "Cuestiona la decisión del detector.",
    branch: "↺ Puede devolver al Detector. También puede escalar y saltar al Ejecutor.",
  },
  { name: "Clasificación", does: "Asigna taxonomía y modus operandi." },
  {
    name: "Adversarial clasificador",
    does: "Revisa la clasificación.",
    branch: "↺ Puede devolver a Clasificación.",
  },
  { name: "Analista", does: "Decide la acción a partir de la evidencia." },
  { name: "Ejecutor", does: "Marca, llama, documenta o escala." },
];

export function AgentPipelineDiagram({ disabled = false }: { disabled?: boolean }) {
  return (
    <section
      aria-label="Cómo fluye una alerta por el agente"
      data-testid="agent-pipeline-diagram"
      className={`rounded-xl border border-border bg-card p-3 ${disabled ? "opacity-60" : ""}`}
    >
      <p className="mb-2 text-[12px] text-text-secondary">
        {disabled
          ? "El segmento está desactivado: sus alertas no recorren este flujo."
          : "Cómo fluye una alerta. Las etapas se configuran en las pestañas de abajo."}
      </p>
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {PIPELINE_STAGES.map((stage, index) => (
          <li key={stage.name} className="rounded-lg border border-border bg-background px-3 py-2">
            <p className="text-[12px] font-semibold text-text-primary">
              {index + 1}. {stage.name}
            </p>
            <p className="mt-0.5 text-[11px] text-text-secondary">{stage.does}</p>
            {stage.branch && <p className="mt-1 text-[11px] text-primary">{stage.branch}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
