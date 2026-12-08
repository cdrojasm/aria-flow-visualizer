import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  filtroLabel,
  listFiltros,
  readFiltroSelectionFromUrl,
  writeFiltroSelectionToUrl,
  type Filtro,
  type FiltroSelection,
  type FiltroSurface,
} from "@/lib/api/filtros.functions";

/* One shared bar for every surface that shows filtros (backend
   docs/FILTROS.md §7). It lists the ACTIVE filtros enabled for the surface
   (GET /filtros?surface=…), each as a multi-select of its labelled buckets
   (categories, Sí/No, ranges, hour bands, plus «Otros» / «Sin dato»).

   mode="single": the surface reads the metrics rollups, which hold one
   filtro per row - picking a value of another filtro replaces the previous
   selection (and says so). mode="multi": tables filter on each alert's
   stored buckets, so filtros combine (AND between filtros, OR within one). */

export function filtroQueryKey(surface: FiltroSurface) {
  return ["filtros", "surface", surface] as const;
}

export function useSurfaceFiltros(surface: FiltroSurface, enabled = true) {
  return useQuery({
    queryKey: filtroQueryKey(surface),
    queryFn: () => listFiltros(surface),
    enabled,
    staleTime: 60_000,
  });
}

function FiltroSelect({
  filtro,
  selected,
  onToggle,
}: {
  filtro: Filtro;
  selected: string[];
  onToggle: (key: string) => void;
}) {
  const labels = selected.map(
    (key) => filtro.options.find((option) => option.key === key)?.label ?? key,
  );
  const summary =
    labels.length === 0
      ? filtro.name
      : labels.length === 1
        ? `${filtro.name}: ${labels[0]}`
        : `${filtro.name}: ${labels.length}`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filtro ${filtro.name}`}
          data-testid={`filtro-${filtro.id}`}
          title={filtro.description || filtro.name}
          className={`inline-flex h-[30px] max-w-[220px] items-center gap-1 rounded-md border px-2 text-[11px] ${
            labels.length
              ? "border-primary bg-primary/10 text-text-primary"
              : "border-input bg-background text-text-secondary"
          }`}
        >
          <span className="truncate">{summary}</span>
          <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <p className="mb-1 px-1 text-[11px] font-semibold text-text-primary">{filtro.name}</p>
        <ul role="listbox" aria-multiselectable="true" aria-label={filtro.name}>
          {filtro.options.map((option) => {
            const active = selected.includes(option.key);
            return (
              <li key={option.key}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => onToggle(option.key)}
                  className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-[12px] hover:bg-muted"
                >
                  <span
                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${
                      active ? "border-primary bg-primary text-primary-foreground" : "border-input"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                  <span className="truncate">{option.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function toggleFiltroSelection(
  selection: FiltroSelection,
  filtroId: string,
  key: string,
  mode: "single" | "multi",
): FiltroSelection {
  const current = selection[filtroId] ?? [];
  const nextBuckets = current.includes(key)
    ? current.filter((value) => value !== key)
    : [...current, key];
  const base = mode === "single" ? {} : { ...selection };
  if (mode === "multi") delete base[filtroId];
  return nextBuckets.length ? { ...base, [filtroId]: nextBuckets } : base;
}

export function FiltroBar({
  surface,
  value,
  onChange,
  mode,
  canManage = false,
  filtros: provided,
}: {
  surface: FiltroSurface;
  value: FiltroSelection;
  onChange: (value: FiltroSelection) => void;
  mode: "single" | "multi";
  /** Shows the link to Configuración → Filtros in the empty state. */
  canManage?: boolean;
  /** Already-loaded filtros of the surface (otherwise fetched here). */
  filtros?: Filtro[];
}) {
  const query = useSurfaceFiltros(surface, provided === undefined);
  const filtros = provided ?? query.data ?? [];
  if (query.isError && provided === undefined)
    return <span className="text-[11px] text-danger">No se pudieron cargar los filtros.</span>;
  if (!filtros.length) {
    if (query.isLoading && provided === undefined) return null;
    return (
      <span className="text-[11px] text-text-secondary" data-testid="filtros-empty">
        No hay filtros para esta vista.
        {canManage && (
          <>
            {" "}
            <a href="/configuracion?tab=filtros" className="underline">
              Crear uno en Configuración → Filtros
            </a>
          </>
        )}
      </span>
    );
  }
  const selectedIds = Object.keys(value).filter((id) => (value[id] ?? []).length);
  return (
    <>
      {filtros.map((filtro) => (
        <FiltroSelect
          key={filtro.id}
          filtro={filtro}
          selected={value[filtro.id] ?? []}
          onToggle={(key) => onChange(toggleFiltroSelection(value, filtro.id, key, mode))}
        />
      ))}
      {mode === "single" && filtros.length > 1 && selectedIds.length > 0 && (
        <span className="text-[10px] text-text-secondary">
          Los indicadores se cortan por un filtro a la vez.
        </span>
      )}
    </>
  );
}

/** Filtro selection kept in the URL (`?filtro=<id>:<bucket>`), so a view
 *  can be shared or reloaded with the same cut. */
export function useFiltroUrlState(): [FiltroSelection, (next: FiltroSelection) => void] {
  const [selection, setSelection] = useState<FiltroSelection>(() => readFiltroSelectionFromUrl());
  const update = useCallback((next: FiltroSelection) => {
    setSelection(next);
    writeFiltroSelectionToUrl(next);
  }, []);
  return [selection, update];
}

export function countFiltroSelection(selection: FiltroSelection): number {
  return Object.values(selection).filter((buckets) => buckets.length > 0).length;
}

/** Table columns: one per filtro of the surface, showing the alert's frozen
 *  bucket with its label ("—" when the alert was never counted for it). */
export function filtroColumns<T extends { filter_values?: Record<string, string> }>(
  filtros: Filtro[],
) {
  return filtros.map((filtro) => ({
    key: `filtro-${filtro.id}`,
    label: filtro.name,
    minWidth: 120,
    render: (row: T) => {
      const key = row.filter_values?.[filtro.id];
      return key ? (
        <span className="text-[12px]">{filtroLabel(filtro, key)}</span>
      ) : (
        <span className="text-text-secondary" title="Alerta anterior al filtro, sin recalcular">
          —
        </span>
      );
    },
    sortValue: (row: T) => {
      const key = row.filter_values?.[filtro.id];
      return key ? filtroLabel(filtro, key) : null;
    },
  }));
}
