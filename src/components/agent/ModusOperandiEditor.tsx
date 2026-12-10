import { useState } from "react";

const TAGS: [string, string][] = [
  ["scale_to_analyst", "Analista"],
  ["send_to_voicebot", "Voicebot"],
  ["handle_by_aria", "ARIA"],
  ["block_soft", "Bloqueo suave"],
  ["block_hard", "Bloqueo duro"],
];
const PLAYBOOK_STEPS: [string, string][] = [
  ["resolution", "Resolución"],
  ["if_no_voicebot", "Si no hay voicebot"],
  ["if_no_analyst", "Si no hay analista"],
];

type Shortage = { resolution_tag?: string; resolution_method_id?: string | null };
type Playbook = { strategy?: string } & Record<string, Shortage | string | undefined>;

const INPUT =
  "w-full rounded border border-border bg-background px-2 py-1 text-xs text-text-primary outline-none focus:ring-2 focus:ring-primary";

const asText = (value: unknown) => (typeof value === "string" ? value : "");

// Editable fields of a modus operandi draft. Saving sends only what changed;
// the server re-verifies it and seals a new version of the draft.
export function ModusOperandiEditor({
  draft,
  taxonomies,
  saving,
  error,
  onSave,
  onCancel,
}: {
  draft: Record<string, unknown>;
  taxonomies: { id: string; name: string }[];
  saving: boolean;
  error: string;
  onSave: (changes: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const initialPlaybook = (draft.playbook ?? {}) as Playbook;
  const initialVariables = Array.isArray(draft.evolved_variables)
    ? (draft.evolved_variables as string[])
    : [];
  const [title, setTitle] = useState(asText(draft.title));
  const [narrative, setNarrative] = useState(asText(draft.narrative));
  const [taxonomy, setTaxonomy] = useState(asText(draft.taxonomy_library_id));
  const [variables, setVariables] = useState(initialVariables.join("\n"));
  const [strategy, setStrategy] = useState(asText(initialPlaybook.strategy));
  const [steps, setSteps] = useState<Record<string, Shortage>>(
    Object.fromEntries(
      PLAYBOOK_STEPS.map(([key]) => [key, (initialPlaybook[key] as Shortage | undefined) ?? {}]),
    ),
  );

  const nextVariables = variables
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const nextPlaybook = {
    strategy: strategy.trim(),
    ...Object.fromEntries(
      PLAYBOOK_STEPS.map(([key]) => [
        key,
        {
          resolution_tag: steps[key]?.resolution_tag ?? null,
          resolution_method_id: steps[key]?.resolution_method_id || null,
        },
      ]),
    ),
  };
  const changes: Record<string, unknown> = {};
  if (title.trim() !== asText(draft.title)) changes.title = title.trim();
  if (narrative.trim() !== asText(draft.narrative)) changes.narrative = narrative.trim();
  if (taxonomy !== asText(draft.taxonomy_library_id)) changes.taxonomy_library_id = taxonomy;
  if (JSON.stringify(nextVariables) !== JSON.stringify(initialVariables))
    changes.evolved_variables = nextVariables;
  const normalizedInitialPlaybook = {
    strategy: asText(initialPlaybook.strategy),
    ...Object.fromEntries(
      PLAYBOOK_STEPS.map(([key]) => {
        const step = (initialPlaybook[key] as Shortage | undefined) ?? {};
        return [
          key,
          {
            resolution_tag: step.resolution_tag ?? null,
            resolution_method_id: step.resolution_method_id || null,
          },
        ];
      }),
    ),
  };
  if (JSON.stringify(nextPlaybook) !== JSON.stringify(normalizedInitialPlaybook))
    changes.playbook = nextPlaybook;
  const dirty = Object.keys(changes).length > 0;

  const taxonomyOptions = taxonomies.some((entry) => entry.id === taxonomy)
    ? taxonomies
    : [...taxonomies, ...(taxonomy ? [{ id: taxonomy, name: `(actual) ${taxonomy}` }] : [])];

  return (
    <div className="mt-3 space-y-2.5" data-testid="modus-operandi-editor">
      <label className="block text-xs font-semibold">
        Título
        <input
          className={`${INPUT} mt-1 font-normal`}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label className="block text-xs font-semibold">
        Narrativa
        <textarea
          className={`${INPUT} mt-1 min-h-[90px] font-normal`}
          value={narrative}
          maxLength={2000}
          onChange={(event) => setNarrative(event.target.value)}
        />
      </label>
      <label className="block text-xs font-semibold">
        Taxonomía
        <select
          className={`${INPUT} mt-1 font-normal`}
          value={taxonomy}
          onChange={(event) => setTaxonomy(event.target.value)}
        >
          <option value="">Selecciona una taxonomía</option>
          {taxonomyOptions.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-semibold">
        Variables que evoluciona (una por línea)
        <textarea
          className={`${INPUT} mt-1 min-h-[60px] font-normal`}
          value={variables}
          onChange={(event) => setVariables(event.target.value)}
        />
      </label>
      <fieldset className="space-y-2 rounded border border-border p-2">
        <legend className="px-1 text-xs font-semibold">Playbook</legend>
        <label className="block text-xs font-semibold">
          Estrategia
          <textarea
            className={`${INPUT} mt-1 min-h-[50px] font-normal`}
            value={strategy}
            onChange={(event) => setStrategy(event.target.value)}
          />
        </label>
        {PLAYBOOK_STEPS.map(([key, label]) => (
          <div key={key} className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold">
              {label}
              <select
                className={`${INPUT} mt-1 font-normal`}
                value={steps[key]?.resolution_tag ?? ""}
                onChange={(event) =>
                  setSteps((current) => ({
                    ...current,
                    [key]: { ...current[key], resolution_tag: event.target.value },
                  }))
                }
              >
                <option value="">Selecciona</option>
                {TAGS.map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold">
              Método (opcional)
              <input
                className={`${INPUT} mt-1 font-normal`}
                value={steps[key]?.resolution_method_id ?? ""}
                onChange={(event) =>
                  setSteps((current) => ({
                    ...current,
                    [key]: { ...current[key], resolution_method_id: event.target.value },
                  }))
                }
              />
            </label>
          </div>
        ))}
      </fieldset>
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded border border-border px-2.5 py-1 text-xs disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => onSave(changes)}
          disabled={!dirty || saving}
          className="rounded bg-primary px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}
