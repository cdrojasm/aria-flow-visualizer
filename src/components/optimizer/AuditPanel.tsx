import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listAgentAudit, type AgentAuditEvent } from "@/lib/api/agent.functions";
import { SPECIALIST_LABEL } from "./labels";

const CLOCK = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "America/Bogota",
});

const CATEGORY_LABEL: Record<AgentAuditEvent["category"], string> = {
  session: "Sesión",
  iteration: "Iteración",
  specialist: "Especialista",
  tool: "Herramienta",
  experiment: "Experimento",
  lease: "Reserva de ejecución",
  release: "Release",
};

const PROBLEM = /fail|error|block|denied|timeout|reject/i;

function duration(ms: number | null) {
  if (ms === null) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Cursor pages are chained with "Cargar más"; the first page refreshes while the agent works. */
export function AuditPanel({ sessionId, live }: { sessionId: string; live: boolean }) {
  const [extra, setExtra] = useState<AgentAuditEvent[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [onlyProblems, setOnlyProblems] = useState(false);
  const first = useQuery({
    queryKey: ["agentAudit", sessionId],
    queryFn: () => listAgentAudit(sessionId, 100),
    refetchInterval: live ? 5_000 : false,
  });
  const nextCursor = cursor ?? first.data?.next_cursor ?? null;
  const loadMore = async () => {
    if (!nextCursor) return;
    const page = await listAgentAudit(sessionId, 100, nextCursor);
    setExtra((current) => [...current, ...page.items]);
    setCursor(page.next_cursor ?? "");
  };
  const all = [...(first.data?.items ?? []), ...extra];
  const rows = all
    .filter((event) => !category || event.category === category)
    .filter((event) => !onlyProblems || PROBLEM.test(`${event.status} ${event.reason_code ?? ""}`));
  const totalCost = all.reduce((sum, event) => sum + (event.cost_micros ?? 0), 0);

  if (first.isLoading)
    return <p className="text-[13px] text-text-secondary">Cargando auditoría…</p>;
  if (first.isError)
    return (
      <p role="alert" className="rounded-lg bg-danger/10 p-3 text-[13px] text-danger">
        No se pudo leer la auditoría de la sesión.
      </p>
    );

  return (
    <section aria-label="Auditoría de la sesión" className="space-y-3" data-testid="audit-panel">
      <p className="text-[12px] text-text-secondary">
        Registro de decisiones del agente: qué hizo cada especialista y herramienta, con qué
        resultado, cuánto tardó y cuánto costó. Sin contenido de clientes.
      </p>
      <div className="flex flex-wrap items-center gap-3 text-[12px]">
        <label className="flex items-center gap-1.5 text-text-secondary">
          Categoría
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-md border border-border bg-card px-2 py-1 text-text-primary"
          >
            <option value="">Todas</option>
            {Object.entries(CATEGORY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-text-secondary">
          <input
            type="checkbox"
            checked={onlyProblems}
            onChange={(event) => setOnlyProblems(event.target.checked)}
          />
          Solo problemas
        </label>
        <span className="ml-auto tabular-nums text-text-secondary">
          {rows.length} de {all.length} registros · costo registrado $
          {(totalCost / 1_000_000).toFixed(4)} USD
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-[12px] text-text-secondary">
          No hay registros con este filtro.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-left text-text-secondary">
                <th className="px-3 py-2 font-medium">Hora</th>
                <th className="px-3 py-2 font-medium">Categoría</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 font-medium">Especialista</th>
                <th className="px-3 py-2 font-medium">Herramienta</th>
                <th className="px-3 py-2 font-medium">Motivo</th>
                <th className="px-3 py-2 text-right font-medium">Duración</th>
                <th className="px-3 py-2 text-right font-medium">Costo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((event) => (
                <tr
                  key={event.event_id}
                  className={`border-t border-border ${PROBLEM.test(`${event.status} ${event.reason_code ?? ""}`) ? "bg-danger/5" : ""}`}
                >
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">
                    {CLOCK.format(new Date(event.occurred_at))}
                  </td>
                  <td className="px-3 py-1.5">
                    {CATEGORY_LABEL[event.category] ?? event.category}
                  </td>
                  <td className="px-3 py-1.5">{event.status}</td>
                  <td className="px-3 py-1.5">
                    {event.specialist
                      ? (SPECIALIST_LABEL[event.specialist] ?? event.specialist)
                      : "—"}
                  </td>
                  <td className="px-3 py-1.5">{event.tool ?? "—"}</td>
                  <td className="px-3 py-1.5 font-mono text-[11px]">{event.reason_code ?? "—"}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {duration(event.duration_ms)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {event.cost_micros === null
                      ? "—"
                      : `$${(event.cost_micros / 1_000_000).toFixed(4)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nextCursor && (
        <button
          type="button"
          onClick={() => void loadMore()}
          className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-text-primary"
        >
          Cargar más
        </button>
      )}
    </section>
  );
}
