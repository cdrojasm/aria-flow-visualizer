import { useState } from "react";

import { type SegmentCode, type SegmentSettings } from "@/data/configs";
import { AgentPipelineDiagram } from "./AgentPipelineDiagram";
import { SegmentAgentSection, type AgentSubTab } from "./SegmentAgentSection";

/* ─── "Agente" tab ───────────────────────────────────────
   Own independent segment picker (not shared with Evaluación - see
   SegmentEvaluationTab.tsx, split out of what used to be one combined
   "Config. por segmento" tab). Segment keys come from the channel
   catalog (see SegmentoTab.tsx), not a fixed enum. The assistant and
   optimizer models are global, not per version: they live in
   Configuración → Asistente y optimizador (AgentSettingsPanel). */

export function SegmentAgentTab({
  value,
  onChange,
  channelLabels,
  disabled,
  versionLlmSelection = {},
  canSelectModels = true,
}: {
  value: Record<SegmentCode, SegmentSettings>;
  onChange: (code: SegmentCode, patch: Partial<SegmentSettings>) => void;
  channelLabels: Record<string, string>;
  disabled?: boolean;
  /** Global model choices are only visible to manager and release manager. */
  canSelectModels?: boolean;
  /** The version's general.llm_selection: what an empty segment choice inherits. */
  versionLlmSelection?: Record<string, string | null>;
}) {
  const orderedCodes = Object.keys(value).sort((a, b) => value[a].order - value[b].order);
  const [selectedCode, setSelected] = useState<SegmentCode>(orderedCodes[0] ?? "");
  const [selectedStage, setSelectedStage] = useState<AgentSubTab>("deterministic");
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

      <AgentPipelineDiagram
        currentStage={selectedStage}
        onStageChange={setSelectedStage}
        disabled={!segment.enabled}
      />
      <SegmentAgentSection
        value={segment.agent}
        onChange={(patch) => onChange(selected, { agent: { ...segment.agent, ...patch } })}
        disabled={disabled}
        versionLlmSelection={versionLlmSelection}
        canSelectModels={canSelectModels}
        segmentLabel={channelLabels[selected] ?? selected}
        selectedStage={selectedStage}
        onStageChange={setSelectedStage}
      />
    </div>
  );
}
