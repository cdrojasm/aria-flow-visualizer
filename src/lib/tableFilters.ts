import { useQuery } from "@tanstack/react-query";
import { getOperationalSettings } from "@/lib/api/operations.functions";

/* Which filters each table shows. The manager / release manager pick them in
   Configuración → Operación → "Filtros por tabla"; the choice is stored in the
   operational settings (`tableFilters`: table id → filter keys). This catalog
   is the source of truth for what a table CAN offer and what it shows when
   nothing was configured. */

export type TableFilterOption = { key: string; label: string; defaultOn: boolean };
export type TableFilterTable = { id: string; label: string; options: TableFilterOption[] };

const opt = (key: string, label: string, defaultOn = true): TableFilterOption => ({
  key,
  label,
  defaultOn,
});

export const TABLE_FILTER_CATALOG: TableFilterTable[] = [
  {
    id: "dashboard",
    label: "Dashboard · filtros superiores",
    options: [
      opt("segment", "Segmento"),
      opt("status", "Estado"),
      opt("resolution_method", "Método de resolución", false),
      opt("configuration_id", "Configuración", false),
    ],
  },
  {
    id: "dashboard.distribution",
    label: "Dashboard · distribución por dimensión",
    options: [
      opt("segment", "Segmento"),
      opt("channel", "Canal", false),
      opt("subchannel", "Subcanal", false),
      opt("resolution_method", "Método de resolución"),
      opt("origin", "Origen", false),
      opt("configuration_id", "Configuración"),
    ],
  },
  {
    id: "monitor",
    label: "Monitor del agente",
    options: [opt("segment", "Segmento"), opt("configuration_id", "Configuración")],
  },
  {
    id: "history",
    label: "Histórico de fraude",
    options: [
      opt("segment", "Segmento"),
      opt("status", "Estado"),
      opt("resolution_method", "Método de resolución"),
    ],
  },
  {
    id: "queue",
    label: "Cola de alertas",
    options: [opt("segment", "Segmento"), opt("rules", "Regla disparada")],
  },
];

export function defaultFilterKeys(tableId: string): string[] {
  const table = TABLE_FILTER_CATALOG.find((t) => t.id === tableId);
  return table ? table.options.filter((o) => o.defaultOn).map((o) => o.key) : [];
}

/* Configured keys for a table, ignoring any key the catalog no longer offers;
   a table with no entry shows its defaults. */
export function resolveFilterKeys(
  tableId: string,
  configured: Record<string, string[]> | undefined,
): string[] {
  const table = TABLE_FILTER_CATALOG.find((t) => t.id === tableId);
  const stored = configured?.[tableId];
  if (!table || !stored) return defaultFilterKeys(tableId);
  const valid = new Set(table.options.map((o) => o.key));
  return stored.filter((key) => valid.has(key));
}

/* Keys a table shows right now. Until the settings load it returns the
   defaults, so a table never flashes empty or shows everything. */
export function useVisibleFilters(tableId: string): string[] {
  const settings = useQuery({
    queryKey: ["operationalSettings"],
    queryFn: () => getOperationalSettings(),
    staleTime: 60_000,
  });
  return resolveFilterKeys(tableId, settings.data?.tableFilters);
}
