import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { Field } from "@/components/configuracion/shared/FormControls";
import { useRole } from "@/hooks/useRole";
import { getOperationalSettings, updateOperationalSettings } from "@/lib/api/operations.functions";
import { apiErrorMessage } from "@/lib/api/errors";

/* Share of finished alerts the LLM judge reviews (Monitor: hallucinations,
   correct data use). It lives in the operational settings (applies at once),
   so this section saves only that field from the SAVED settings. */
export function ReasoningEvaluationSection({ readOnly }: { readOnly?: boolean }) {
  const queryClient = useQueryClient();
  const { user } = useRole();
  const query = useQuery({ queryKey: ["operationalSettings"], queryFn: getOperationalSettings });
  const saved = query.data?.reasoningEvaluationSampleRate;
  const [percent, setPercent] = useState("");
  useEffect(() => {
    if (saved !== undefined) setPercent(String(Math.round(saved * 10000) / 100));
  }, [saved]);

  const value = percent.trim() === "" ? Number.NaN : Number(percent) / 100;
  const valid = Number.isFinite(value) && value >= 0 && value <= 1;
  const dirty = saved !== undefined && valid && value !== saved;
  const save = useMutation({
    mutationFn: () =>
      updateOperationalSettings({
        data: {
          settings: { ...query.data!, reasoningEvaluationSampleRate: value },
          changedBy: user?.email ?? null,
        },
      }),
    onSuccess: (updated) => queryClient.setQueryData(["operationalSettings"], updated),
  });

  return (
    <section className="bg-card rounded-xl border border-border shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
      <div className="px-6 py-4 border-b border-border">
        <h2 className="text-[14px] font-semibold text-text-primary">Evaluación de razonamiento</h2>
        <p className="text-[12px] text-text-secondary mt-0.5">
          Porcentaje de alertas finalizadas que un evaluador LLM revisa para medir alucinaciones y
          uso correcto de datos (Monitor). 0 % lo desactiva.
        </p>
      </div>
      <div className="p-6">
        <Field
          label="Muestra evaluada"
          hint="Entre 0 % y 100 %. Más muestra da indicadores más precisos a cambio de más llamadas al LLM."
        >
          <div className="flex items-center gap-2">
            <input
              type="number"
              aria-label="Porcentaje de muestreo de evaluación"
              min={0}
              max={100}
              step={0.5}
              disabled={readOnly || query.isLoading}
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              className="w-24 h-9 rounded-md border border-border px-3 text-[13px] focus:outline-none focus:border-primary"
            />
            <span className="text-[12px] text-text-secondary">%</span>
            <button
              type="button"
              disabled={!dirty || !!readOnly || save.isPending}
              onClick={() => save.mutate()}
              className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {save.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Guardar
            </button>
          </div>
          {!valid && (
            <p className="mt-1 text-[12px] text-danger">Debe ser un valor entre 0 y 100.</p>
          )}
          {save.isError && (
            <p role="alert" className="mt-1 text-[12px] text-danger">
              {apiErrorMessage(save.error)}
            </p>
          )}
        </Field>
      </div>
    </section>
  );
}
