import { useState } from "react";

import { LlmElementSelect } from "@/components/llm/LlmElementSelect";
import { type SegmentCode, type SegmentSettings } from "@/data/configs";
import { SegmentAgentSection } from "./SegmentAgentSection";

/* ─── "Agente" tab ───────────────────────────────────────
   Own independent segment picker (not shared with Evaluación - see
   SegmentEvaluationTab.tsx, split out of what used to be one combined
   "Config. por segmento" tab). Segment keys come from the channel
   catalog (see SegmentoTab.tsx), not a fixed enum. */

export function SegmentAgentTab({
  value,
  onChange,
  channelLabels,
  disabled,
  versionLlmSelection = {},
  onVersionLlmSelectionChange,
}: {
  value: Record<SegmentCode, SegmentSettings>;
  onChange: (code: SegmentCode, patch: Partial<SegmentSettings>) => void;
  channelLabels: Record<string, string>;
  disabled?: boolean;
  versionLlmSelection?: Record<string, string | null>;
  onVersionLlmSelectionChange?: (next: Record<string, string | null>) => void;
}) {
  const orderedCodes = Object.keys(value).sort((a, b) => value[a].order - value[b].order);
  const [selectedCode, setSelected] = useState<SegmentCode>(orderedCodes[0] ?? "");
  // The picked segment can leave `value` (e.g. deactivated in the catalog
  // while this tab is open): fall back to the first one still shown.
  const selected = selectedCode in value ? selectedCode : (orderedCodes[0] ?? "");
  const segment = value[selected];

  if (!segment) return null;

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-30 -mx-1 bg-background/95 py-2 backdrop-blur">
        <div
          data-testid="agent-segment-picker"
          className="flex items-center gap-1 bg-card rounded-xl border border-border p-1.5 w-fit"
        >
          {orderedCodes.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelected(code)}
              className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                selected === code
                  ? "bg-primary text-white"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {channelLabels[code] ?? code}
            </button>
          ))}
        </div>
      </div>

      <SegmentAgentSection
        value={segment.agent}
        onChange={(patch) => onChange(selected, { agent: { ...segment.agent, ...patch } })}
        disabled={disabled}
        versionLlmSelection={versionLlmSelection}
        segmentLabel={channelLabels[selected] ?? selected}
      />

      {/* Models of the agent's own helpers: one choice for the whole version. */}
      <section className="space-y-2" data-testid="assistant-models">
        <div className="px-1">
          <h2 className="text-[15px] font-semibold text-text-primary">
            Modelos del asistente y del optimizador
          </h2>
          <p className="mt-0.5 text-[12px] text-text-secondary">
            Aplican a toda la versión de configuración, no a un segmento.
          </p>
        </div>
        {["assistant_chat", "agent_drafts", "optimizer"].map((element) => (
          <LlmElementSelect
            key={element}
            element={element}
            value={versionLlmSelection[element]}
            scope="Aplica a toda la versión"
            disabled={disabled || !onVersionLlmSelectionChange}
            onChange={(name) =>
              onVersionLlmSelectionChange?.({ ...versionLlmSelection, [element]: name })
            }
          />
        ))}
      </section>
    </div>
  );
}
