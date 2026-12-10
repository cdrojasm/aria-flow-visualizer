import { Loader2, Undo2, Wand2 } from "lucide-react";
import { useState } from "react";

import { generatePrompt } from "@/lib/api/promptGeneration.functions";

/** The tools a step's agent has switched on, as the generator should name them. */
export function enabledToolNames(config: {
  watchlistEnabled?: boolean;
  calculatorEnabled?: boolean;
  xgboostEnabled?: boolean;
  research?: { vectorStore?: { enabled: boolean }; historyPandas?: { enabled: boolean } };
}): string[] {
  return [
    config.watchlistEnabled && "Consulta de listas negras y blancas",
    config.calculatorEnabled && "Calculadora",
    config.xgboostEnabled && "Puntaje del modelo XGBoost",
    config.research?.vectorStore?.enabled && "Búsqueda en Vector Store (search_vector_store)",
    config.research?.historyPandas?.enabled && "Análisis de historial de transacciones",
  ].filter((name): name is string => !!name);
}

/* One click writes (or improves) the prompt of one step from the active
   variables and the tools that step has enabled. */
export function MagicPromptButton({
  step,
  prompt,
  variables,
  tools = [],
  outputLabels = [],
  onGenerated,
  disabled,
}: {
  step: string;
  prompt: string;
  variables: string[];
  tools?: string[];
  outputLabels?: string[];
  onGenerated: (prompt: string, promptVars: string[]) => void;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The replaced text, offered back until the next generation.
  const [previous, setPrevious] = useState<string | null>(null);

  const generate = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await generatePrompt({
        data: { step, variables, tools, outputLabels, currentPrompt: prompt },
      });
      setPrevious(prompt);
      onGenerated(result.prompt, result.variables);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar el prompt.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mb-1.5 flex flex-wrap items-center justify-end gap-3">
      {error && (
        <span role="alert" className="text-[11px] text-danger">
          {error}
        </span>
      )}
      {previous !== null && !pending && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onGenerated(
              previous,
              variables.filter((v) => previous.includes(`{${v}}`)),
            );
            setPrevious(null);
          }}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-text-secondary hover:text-primary disabled:opacity-50"
        >
          <Undo2 className="h-3 w-3" /> Deshacer
        </button>
      )}
      <button
        type="button"
        onClick={generate}
        disabled={disabled || pending}
        title="Usa las variables activas y las herramientas habilitadas de este paso"
        aria-label={`Generar prompt con IA: ${step}`}
        className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 px-2.5 py-1 text-[12px] font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
      >
        {pending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Wand2 className="h-3.5 w-3.5" />
        )}
        {pending ? "Generando…" : prompt.trim() ? "Mejorar con IA" : "Generar con IA"}
      </button>
    </div>
  );
}
