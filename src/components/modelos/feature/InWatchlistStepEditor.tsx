import { useQuery } from "@tanstack/react-query";
import type { RecipeStep } from "@/lib/api/feature-recipes.functions";
import { listWatchlists } from "@/lib/api/watchlist.functions";

/**
 * Parameters of an in_watchlist step: which watchlists to check and the
 * event-date path that makes training point-in-time (only list entries added
 * before the event count; entries with an unknown date give a missing value).
 */
export function InWatchlistStepEditor({
  step,
  inputClass,
  pathListId,
  onChange,
}: {
  step: RecipeStep;
  inputClass: string;
  pathListId?: string;
  onChange: (patch: Partial<RecipeStep>) => void;
}) {
  const watchlists = useQuery({
    queryKey: ["watchlists", "feature-step"],
    queryFn: () => listWatchlists({ data: {} }),
  });
  const selected = new Set(step.watchlist_ids ?? []);
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange({ watchlist_ids: [...next] });
  };
  return (
    <div className="space-y-2" data-testid="in-watchlist-editor">
      <fieldset className="space-y-1">
        <legend className="text-[12px] font-medium text-text-secondary">
          Watchlists a consultar
        </legend>
        {watchlists.isLoading && <p className="text-xs text-text-secondary">Cargando…</p>}
        {watchlists.isError && (
          <p className="text-xs text-danger">No se pudieron cargar las watchlists.</p>
        )}
        {(watchlists.data ?? []).map((entry) => (
          <label key={entry.id} className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={selected.has(entry.id)}
              onChange={() => toggle(entry.id)}
              aria-label={`Usar watchlist ${entry.name}`}
            />
            {entry.name}
            <span className="text-text-secondary">
              · {entry.list_type} · {entry.element_count} elementos
              {entry.active ? "" : " · inactiva"}
            </span>
          </label>
        ))}
        {[...selected]
          .filter((id) => !(watchlists.data ?? []).some((entry) => entry.id === id))
          .map((id) => (
            <p key={id} className="text-xs text-danger">
              La watchlist {id} ya no existe.
            </p>
          ))}
      </fieldset>
      <label className="block space-y-1">
        <span className="block text-[12px] font-medium text-text-secondary">
          Fecha del evento (para entrenar sin fuga)
        </span>
        <input
          className={inputClass}
          list={pathListId}
          value={step.as_of_path ?? ""}
          placeholder="p. ej. event_time"
          onChange={(e) => onChange({ as_of_path: e.target.value || undefined })}
        />
      </label>
      {!step.as_of_path && (
        <p className="text-xs text-warning">
          Sin fecha del evento la pertenencia se evalúa con la lista actual: al entrenar puede
          filtrar información del futuro.
        </p>
      )}
    </div>
  );
}
