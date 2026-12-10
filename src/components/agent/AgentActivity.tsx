import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

export type ActivityStep = { key: string; label: string; startedAt: number };

const SLOW_SECONDS = 30;
const STUCK_SECONDS = 90;

function formatElapsed(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

// What the agent is doing right now, with a running clock. The state comes from
// the panel itself (sending, waiting for the reply, generating a draft); the
// "last check" line proves the polling is alive.
export function AgentActivity({
  steps,
  lastCheckAt,
  pollError,
  turnSteps = [],
}: {
  turnSteps?: { seq: number; summary: string; duration_ms: number | null }[];
  steps: ActivityStep[];
  lastCheckAt: number;
  pollError: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  const active = steps.length > 0;
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [active]);
  if (!active) return null;
  return (
    <div className="space-y-1" role="status" aria-live="polite" data-testid="agent-activity">
      {steps.map((step) => {
        const seconds = (now - step.startedAt) / 1_000;
        const tone =
          seconds >= STUCK_SECONDS
            ? "border-danger/40 text-danger"
            : seconds >= SLOW_SECONDS
              ? "border-amber-400/60 text-amber-700"
              : "border-primary/30 text-text-secondary";
        return (
          <div
            key={step.key}
            className={`rounded-md border bg-card px-2.5 py-1.5 text-[11px] ${tone}`}
          >
            <div className="flex items-center gap-1.5">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span className="font-medium">{step.label}</span>
              <span className="ml-auto font-mono tabular-nums">{formatElapsed(seconds)}</span>
            </div>
            {seconds >= STUCK_SECONDS ? (
              <p className="mt-0.5">
                Lleva demasiado tiempo: es posible que el agente haya fallado. Si no responde,
                vuelve a enviar el mensaje.
              </p>
            ) : seconds >= SLOW_SECONDS ? (
              <p className="mt-0.5">Está tardando más de lo normal; sigo consultando.</p>
            ) : null}
          </div>
        );
      })}
      {turnSteps.length > 0 && (
        <ol className="space-y-0.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-[11px] text-text-secondary">
          {turnSteps.map((step) => (
            <li key={step.seq} className="flex justify-between gap-2">
              <span>{step.summary}</span>
              {step.duration_ms !== null && (
                <span className="font-mono tabular-nums">
                  {(step.duration_ms / 1_000).toFixed(1)} s
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="text-[10px] text-text-secondary">
        {pollError
          ? "Sin conexión con el servidor; reintentando…"
          : `Actualizando cada 1,5 s · última comprobación hace ${Math.max(0, Math.floor((now - lastCheckAt) / 1_000))} s`}
      </p>
    </div>
  );
}
