import type { ApiDimensionBucket } from "@/lib/api/metrics.functions";
import { filtroLabel, type Filtro } from "@/lib/api/filtros.functions";

/* "Por filtro" card of the dashboard: for each filtro enabled there, how
   the alerts of the range fall in its buckets (alert_filter rollups, the
   same dimension filters as the rest of the page). Counts are additive, so
   the bars are sums of periods. A filtro counts from its activation (or
   from the start of its backfill) - the card says so. */

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function FiltroDistributionCard({
  filtros,
  distributions,
  selected,
}: {
  filtros: Filtro[];
  distributions: Record<string, ApiDimensionBucket[]> | undefined;
  selected?: Record<string, string[]>;
}) {
  if (!filtros.length) return null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="filtro-distributions">
      {filtros.map((filtro) => {
        const buckets = distributions?.[filtro.id] ?? [];
        const byKey = new Map(buckets.map((b) => [b.value, b]));
        const rows = filtro.options
          .map((option) => ({ ...option, alerts: byKey.get(option.key)?.alerts ?? 0 }))
          .filter((row) => row.alerts > 0 || !["__other__", "unknown"].includes(row.key));
        const total = rows.reduce((sum, row) => sum + row.alerts, 0);
        const max = Math.max(1, ...rows.map((row) => row.alerts));
        const chosen = selected?.[filtro.id] ?? [];
        return (
          <div
            key={filtro.id}
            className="rounded-lg border border-border p-3"
            data-testid={`filtro-distribution-${filtro.id}`}
          >
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-[13px] font-semibold text-text-primary">{filtro.name}</p>
              <p className="text-[11px] text-text-secondary">
                Cuenta desde {formatDate(filtro.counting_since)}
              </p>
            </div>
            {total === 0 ? (
              <p className="text-[12px] text-text-secondary">
                Sin alertas contadas en este rango. Un filtro nuevo cuenta desde que se activa; para
                ver el pasado, recalcula su histórico en Configuración → Filtros.
              </p>
            ) : (
              <ul className="space-y-1">
                {rows.map((row) => (
                  <li key={row.key} className="flex items-center gap-2 text-[12px]">
                    <span
                      className={`w-32 shrink-0 truncate ${chosen.includes(row.key) ? "font-semibold" : ""}`}
                      title={filtroLabel(filtro, row.key)}
                    >
                      {row.label}
                    </span>
                    <span className="h-2 flex-1 rounded bg-muted">
                      <span
                        className="block h-2 rounded bg-primary"
                        style={{ width: `${(row.alerts / max) * 100}%` }}
                      />
                    </span>
                    <span className="w-14 shrink-0 text-right tabular-nums">
                      {row.alerts.toLocaleString("es-CO")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
