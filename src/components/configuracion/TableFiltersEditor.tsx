import { TABLE_FILTER_CATALOG, defaultFilterKeys, resolveFilterKeys } from "@/lib/tableFilters";

/* Manager / release manager: which filters each table offers. Unchecking all
   of a table's filters hides its filter bar. Stored in the operational
   settings, so it applies to everyone as soon as it is saved. */
export function TableFiltersEditor({
  value,
  onChange,
  disabled,
}: {
  value: Record<string, string[]>;
  onChange: (next: Record<string, string[]>) => void;
  disabled?: boolean;
}) {
  const toggle = (tableId: string, key: string, on: boolean) => {
    const table = TABLE_FILTER_CATALOG.find((t) => t.id === tableId);
    if (!table) return;
    const current = new Set(resolveFilterKeys(tableId, value));
    if (on) current.add(key);
    else current.delete(key);
    // Catalog order keeps the filters in a predictable place on screen.
    const keys = table.options.map((o) => o.key).filter((k) => current.has(k));
    const next = { ...value, [tableId]: keys };
    const isDefault = JSON.stringify(keys) === JSON.stringify(defaultFilterKeys(tableId));
    if (isDefault) delete next[tableId];
    onChange(next);
  };

  return (
    <div className="divide-y divide-border">
      {TABLE_FILTER_CATALOG.map((table) => {
        const enabled = new Set(resolveFilterKeys(table.id, value));
        return (
          <div key={table.id} className="px-6 py-4">
            <div className="text-[13px] font-medium text-text-primary">{table.label}</div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {table.options.map((option) => (
                <label
                  key={option.key}
                  className="inline-flex items-center gap-2 text-[12px] text-text-primary"
                >
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={enabled.has(option.key)}
                    aria-label={`${table.label}: ${option.label}`}
                    onChange={(e) => toggle(table.id, option.key, e.target.checked)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
