import { useState } from "react";

import { LlmElementSelect } from "@/components/llm/LlmElementSelect";
import { type SegmentCode, type SegmentSettings } from "@/data/configs";
import { SegmentEvaluationSection } from "./SegmentEvaluationSection";

/* ─── "Evaluación" tab ───────────────────────────────────
   Own independent segment picker (not shared with Agente - see
   SegmentAgentTab.tsx, split out of what used to be one combined
   "Config. por segmento" tab). Now also covers sampling (interval,
   filters/distribution) - former standalone "Muestreo" tab, merged in
   since both operate on the same SegmentMonitoringConfig. Segment keys
   come from the channel catalog (see SegmentoTab.tsx), not a fixed enum. */

export function SegmentEvaluationTab({
  value,
  onChange,
  channelLabels,
  disabled,
  versionLlmSelection = {},
}: {
  value: Record<SegmentCode, SegmentSettings>;
  onChange: (code: SegmentCode, patch: Partial<SegmentSettings>) => void;
  channelLabels: Record<string, string>;
  disabled?: boolean;
  versionLlmSelection?: Record<string, string | null>;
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
      <div
        data-testid="evaluation-segment-picker"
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

      {/* The reasoning judge grades the alerts of this segment; empty inherits the version's. */}
      <LlmElementSelect
        compact
        element="judge"
        value={segment.agent.llmSelection?.judge}
        inherited={versionLlmSelection.judge}
        scope={`Solo para el segmento ${channelLabels[selected] ?? selected}`}
        disabled={disabled}
        onChange={(name) =>
          onChange(selected, {
            agent: {
              ...segment.agent,
              llmSelection: { ...(segment.agent.llmSelection ?? {}), judge: name },
            },
          })
        }
      />

      <SegmentEvaluationSection
        value={segment.monitoring}
        onChange={(patch) =>
          onChange(selected, { monitoring: { ...segment.monitoring, ...patch } })
        }
        extraVariables={segment.agent.profiling.fieldEnrichment.recipes
          .filter((r) => r.enabled)
          .map((r) => r.name)}
        disabled={disabled}
      />
    </div>
  );
}
