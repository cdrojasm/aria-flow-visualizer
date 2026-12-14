import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useVisibleFilters } from "@/lib/tableFilters";
import { DEFAULT_SEGMENT_CODE, DEFAULT_SEGMENT_LABEL } from "@/data/configs";
import {
  CHANNEL_LIBRARY_ACTIVE_KEY,
  listChannelLibraryEntries,
} from "@/lib/api/channelLibrary.functions";
import { listConfigurations } from "@/lib/api/configurations.functions";
import {
  RESOLUTION_METHOD_LABELS,
  STATUS_LABELS,
  type FilterSelection,
} from "@/lib/api/metricsMapping";

/* System dimensions shared by /dashboard, /monitor, /historico-fraude and
   /cola. Cuts over alert data (channel, amount, hour…) are NOT here: those are
   the filtros the manager configures (FiltroBar, Configuración → Filtros).
   - segment: Biblioteca → Segmentos catalog (channel_library; its code is the
     segment key a configuration resolves alerts into);
   - status / resolution method: the backend enums;
   - configuration: the configurations list.
   "unknown" is a real filter value on the backend (alerts with no value for
   that dimension). */

export type FilterDimension = "segment" | "status" | "resolution_method" | "configuration_id";

type Option = { value: string; label: string };

const ALL = "__all__";

function FilterSelect({
  label,
  allLabel,
  value,
  options,
  onChange,
  width = "w-[150px]",
}: {
  label: string;
  allLabel: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string | undefined) => void;
  width?: string;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
      <SelectTrigger className={`h-[30px] ${width} text-[11px]`} aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MetricsFilterBar({
  value,
  onChange,
  dimensions,
  table,
}: {
  value: FilterSelection;
  onChange: (value: FilterSelection) => void;
  /* Filters this screen supports. */
  dimensions: FilterDimension[];
  /* Table id in lib/tableFilters.ts: only the filters the manager enabled for
     it are shown (a hidden filter's selection is dropped). */
  table?: string;
}) {
  const visibleKeys = useVisibleFilters(table ?? "");
  const shown = table ? dimensions.filter((d) => visibleKeys.includes(d)) : dimensions;
  const has = (d: FilterDimension) => shown.includes(d);
  const hiddenSelected = dimensions.some((d) => !shown.includes(d) && value[d] !== undefined);
  useEffect(() => {
    if (!hiddenSelected) return;
    const next = { ...value };
    for (const d of dimensions) if (!shown.includes(d)) delete next[d];
    onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenSelected]);
  const segmentsQuery = useQuery({
    queryKey: CHANNEL_LIBRARY_ACTIVE_KEY,
    queryFn: () => listChannelLibraryEntries({ data: { activeOnly: true } }),
    enabled: has("segment"),
  });
  const configurationsQuery = useQuery({
    // Names only: archived configurations still label their history.
    queryKey: ["configurations", "withArchived"],
    queryFn: () => listConfigurations({ data: { includeArchived: true } }),
    enabled: has("configuration_id"),
  });
  const set = (name: FilterDimension) => (v: string | undefined) =>
    onChange({ ...value, [name]: v });

  const withSelected = (options: Option[], selected: string | undefined) =>
    selected && !options.some((o) => o.value === selected)
      ? [...options, { value: selected, label: selected }]
      : options;

  const segmentOptions: Option[] = [
    ...(segmentsQuery.data ?? []).map((c) => ({ value: c.code, label: c.name })),
    { value: DEFAULT_SEGMENT_CODE, label: DEFAULT_SEGMENT_LABEL },
    { value: "unknown", label: "Sin segmento" },
  ];
  const configurationOptions: Option[] = [
    ...new Map((configurationsQuery.data ?? []).map((c) => [c.configuration_id, c.name])).entries(),
  ].map(([id, name]) => ({ value: id, label: name }));
  return (
    <>
      {has("segment") && (
        <FilterSelect
          label="Segmento"
          allLabel="Todos los segmentos"
          value={value.segment}
          options={withSelected(segmentOptions, value.segment)}
          onChange={set("segment")}
        />
      )}
      {has("status") && (
        <FilterSelect
          label="Estado"
          allLabel="Todos los estados"
          value={value.status}
          options={Object.entries(STATUS_LABELS).map(([v, label]) => ({ value: v, label }))}
          onChange={set("status")}
        />
      )}
      {has("resolution_method") && (
        <FilterSelect
          label="Método de resolución"
          allLabel="Todos los métodos"
          value={value.resolution_method}
          width="w-[160px]"
          options={Object.entries(RESOLUTION_METHOD_LABELS).map(([v, label]) => ({
            value: v,
            label,
          }))}
          onChange={set("resolution_method")}
        />
      )}
      {has("configuration_id") && (
        <FilterSelect
          label="Configuración"
          allLabel="Todas las configuraciones"
          value={value.configuration_id}
          width="w-[180px]"
          options={withSelected(configurationOptions, value.configuration_id)}
          onChange={set("configuration_id")}
        />
      )}
    </>
  );
}
