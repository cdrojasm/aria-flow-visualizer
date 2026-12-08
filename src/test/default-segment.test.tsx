import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SegmentoTab } from "@/components/configuracion/SegmentoTab";
import {
  buildSegmentsFromChannels,
  DEFAULT_SEGMENT_CODE,
  DEFAULT_SEGMENT_ORDER,
  withDefaultSegment,
} from "@/data/configs";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));

describe("default segment", () => {
  it("is added to every new set of segments, always on, catch-all and last", () => {
    const segments = buildSegmentsFromChannels([{ code: "tarjetas" }]);
    expect(Object.keys(segments)).toEqual(["tarjetas", DEFAULT_SEGMENT_CODE]);
    const fallback = segments[DEFAULT_SEGMENT_CODE];
    expect(fallback.enabled).toBe(true);
    expect(fallback.order).toBe(DEFAULT_SEGMENT_ORDER);
    expect(fallback.filter.conditions).toEqual([]);
  });

  it("keeps the fallback's own agent settings but re-normalizes the rest", () => {
    const segments = buildSegmentsFromChannels([]);
    const tuned = {
      ...segments[DEFAULT_SEGMENT_CODE],
      enabled: false,
      order: 0,
      agent: { ...segments[DEFAULT_SEGMENT_CODE].agent, llmSelection: { analyst: "preciso" } },
    };
    const normalized = withDefaultSegment({ [DEFAULT_SEGMENT_CODE]: tuned })[DEFAULT_SEGMENT_CODE];
    expect(normalized.agent.llmSelection).toEqual({ analyst: "preciso" });
    expect(normalized.enabled).toBe(true);
    expect(normalized.order).toBe(DEFAULT_SEGMENT_ORDER);
  });

  it("is shown apart in Segmento: no filter, no delete, processing locked on", () => {
    render(
      <SegmentoTab
        value={buildSegmentsFromChannels([{ code: "tarjetas" }])}
        onChange={() => undefined}
        channels={[{ code: "tarjetas", name: "Tarjetas" }]}
        allowChannelManagement
        allowProcessingToggle
      />,
    );
    const card = screen.getByTestId("default-segment-card");
    expect(within(card).getByText("Por defecto (sin segmento)")).toBeInTheDocument();
    expect(within(card).getByRole("switch")).toBeDisabled();
    expect(within(card).getByRole("switch")).toBeChecked();
    expect(within(card).queryByTitle("Quitar segmento de esta configuración")).toBeNull();
    // Only the channel card offers deletion.
    expect(screen.getAllByTitle("Quitar segmento de esta configuración")).toHaveLength(1);
  });
});
