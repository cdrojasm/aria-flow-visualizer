import { RESOLUTION_TAG_LABELS, type ResolutionTag, type ShortageBehavior } from "@/data/configs";
import type { ResolutionMethodResponse } from "@/lib/api/resolutionMethod.functions";

/* Picks one entry from the resolution-method catalog (see
   ResolutionMethodsPanel). The picked entry's tag is copied next to
   its id (backend's ShortageBehavior), so readers can branch on the tag
   without a catalog lookup. `allowedTags` narrows the catalog - e.g. a
   playbook's "if no voicebot" fallback can't route back to the voicebot. */
export function ResolutionMethodPicker({
  value,
  onChange,
  name,
  allowedTags,
  resolutionMethods,
  disabled,
}: {
  value: ShortageBehavior;
  onChange: (v: ShortageBehavior) => void;
  name: string;
  allowedTags?: ResolutionTag[];
  resolutionMethods: ResolutionMethodResponse[];
  disabled?: boolean;
}) {
  const options = allowedTags
    ? resolutionMethods.filter((m) => allowedTags.includes(m.resolution_tag as ResolutionTag))
    : resolutionMethods;
  const selectedMissing =
    !!value.resolutionMethodId && !options.some((m) => m.id === value.resolutionMethodId);
  const selected = resolutionMethods.find((m) => m.id === value.resolutionMethodId);
  return (
    <div className="min-w-0 space-y-1">
      <select
        aria-label={name}
        disabled={disabled}
        value={value.resolutionMethodId ?? ""}
        onChange={(e) => {
          const method = options.find((m) => m.id === e.target.value);
          if (!method) return;
          onChange({
            resolutionMethodId: method.id,
            resolutionTag: method.resolution_tag as ResolutionTag,
          });
        }}
        className="h-9 w-full min-w-0 rounded-md border border-border px-3 text-[13px] focus:outline-none focus:border-primary bg-background disabled:opacity-60"
      >
        {!value.resolutionMethodId && (
          <option value="" disabled>
            {`Selecciona un método (por defecto: ${RESOLUTION_TAG_LABELS[value.resolutionTag]})`}
          </option>
        )}
        {selectedMissing && (
          <option value={value.resolutionMethodId ?? ""} disabled>
            Método inactivo ({RESOLUTION_TAG_LABELS[value.resolutionTag]})
          </option>
        )}
        {options.map((m) => (
          <option key={m.id} value={m.id}>
            {m.value} ({RESOLUTION_TAG_LABELS[m.resolution_tag as ResolutionTag]})
          </option>
        ))}
      </select>
      {selected?.description && (
        <p className="text-[11px] text-text-secondary">{selected.description}</p>
      )}
      {!!selected?.parameters.length && (
        <p className="text-[11px] text-text-secondary">
          Campos JSON:{" "}
          <span className="font-mono">
            {selected.parameters.map((p) => (p.required ? `${p.name}*` : p.name)).join(", ")}
          </span>
        </p>
      )}
    </div>
  );
}
