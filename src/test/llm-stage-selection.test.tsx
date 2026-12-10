import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { SegmentAgentTab } from "@/components/configuracion/SegmentAgentTab";
import { SegmentEvaluationTab } from "@/components/configuracion/SegmentEvaluationTab";
import {
  defaultSegmentAgent,
  defaultSegmentMonitoring,
  type SegmentSettings,
} from "@/data/configs";

const catalog = {
  entries: [
    { name: "rapido", deployment: "gpt-fast" },
    { name: "preciso", deployment: "gpt-big" },
  ],
  elements: [
    "profiling",
    "detector",
    "classification",
    "executor",
    "history_research",
    "report",
    "judge",
    "assistant_chat",
    "agent_drafts",
    "optimizer",
  ].map((element) => ({ element, group: "workflow", default_deployment: `default-${element}` })),
};
const server = setupServer(http.get("*/api/v0/llm-catalog", () => HttpResponse.json(catalog)));
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function segment(order: number, enabled = true): SegmentSettings {
  return {
    enabled,
    order,
    agent: defaultSegmentAgent(),
    monitoring: defaultSegmentMonitoring(),
  } as unknown as SegmentSettings;
}

function Harness({
  evaluation = false,
  inactiveSegment = false,
  canSelectModels = true,
}: {
  evaluation?: boolean;
  inactiveSegment?: boolean;
  canSelectModels?: boolean;
}) {
  const [segments, setSegments] = useState<Record<string, SegmentSettings>>({
    digital: segment(0, !inactiveSegment),
    tarjetas: segment(1),
  });
  const [version] = useState<Record<string, string | null>>({ detector: "preciso" });
  const Tab = evaluation ? SegmentEvaluationTab : SegmentAgentTab;
  return (
    <QueryClientProvider client={new QueryClient()}>
      <Tab
        value={segments}
        onChange={(code, patch) =>
          setSegments((current) => ({ ...current, [code]: { ...current[code], ...patch } }))
        }
        channelLabels={{ digital: "Canales digitales", tarjetas: "Tarjetas" }}
        versionLlmSelection={version}
        canSelectModels={canSelectModels}
      />
      <output data-testid="state">
        {JSON.stringify({
          digital: segments.digital.agent.llmSelection,
          tarjetas: segments.tarjetas.agent.llmSelection,
          version,
        })}
      </output>
    </QueryClientProvider>
  );
}

const state = () => JSON.parse(screen.getByTestId("state").textContent ?? "{}");

describe("model of language next to each stage", () => {
  it("chooses the detector model per segment and inherits the version's by default", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("pipeline-stage-detector"));
    const select = await screen.findByTestId("llm-select-detector");
    expect(select).toHaveDisplayValue("Heredar de la versión: preciso (gpt-big)");
    expect(screen.getByTestId("llm-element-detector")).toHaveAttribute(
      "title",
      "Solo para el segmento Canales digitales",
    );
    const labels = screen.getByPlaceholderText("detected, not-detected");
    const prompt = screen.getByPlaceholderText(/Evalúa si la alerta/);
    expect(labels.compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(select.compareDocumentPosition(prompt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.selectOptions(select, "rapido");
    expect(state().digital).toEqual({ detector: "rapido" });
    expect(state().tarjetas).toEqual({});
    // The history research used inside the detector is also this segment's.
    await user.selectOptions(screen.getByTestId("llm-select-history_research"), "rapido");
    expect(state().digital).toEqual({ detector: "rapido", history_research: "rapido" });
    expect(state().tarjetas).toEqual({});
    expect(state().version).toEqual({ detector: "preciso" });
  });

  it("puts the report model in the executor and no assistant/optimizer models in Agente", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("pipeline-stage-detector"));
    await screen.findByTestId("llm-select-detector");
    // 16.14/16.16: global models live in Asistente y optimizador, never in a stage.
    expect(screen.queryByTestId("assistant-models")).not.toBeInTheDocument();
    expect(screen.queryByTestId("llm-select-assistant_chat")).not.toBeInTheDocument();
    expect(screen.queryByTestId("llm-select-optimizer")).not.toBeInTheDocument();
    expect(screen.queryByTestId("llm-select-agent_drafts")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("pipeline-stage-executor"));
    const report = await screen.findByTestId("llm-select-report");
    expect(screen.getByTestId("llm-select-executor")).toBeInTheDocument();
    await user.selectOptions(report, "preciso");
    expect(state().digital).toEqual({ report: "preciso" });
    expect(state().version).toEqual({ detector: "preciso" });
  });

  it("lets the pipeline diagram select and navigate stages from the keyboard", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const detector = screen.getByTestId("pipeline-stage-detector");
    await user.click(detector);
    expect(detector).toHaveAttribute("aria-current", "step");
    detector.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByTestId("pipeline-stage-detectorAdversarial")).toHaveAttribute(
      "aria-current",
      "step",
    );
  });

  it("marks every stage as inactive when its segment is deactivated", () => {
    render(<Harness inactiveSegment />);
    expect(screen.getByTestId("pipeline-stage-deterministic")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByTestId("pipeline-stage-executor")).toHaveTextContent("Desactivado");
  });

  it("hides stage model choices from a channel manager without changing saved choices", async () => {
    const user = userEvent.setup();
    render(<Harness canSelectModels={false} />);
    expect(screen.queryByTestId("stage-models")).not.toBeInTheDocument();
    expect(screen.queryByTestId("llm-select-optimizer")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("pipeline-stage-detector"));
    expect(screen.queryByTestId("stage-models")).not.toBeInTheDocument();
    expect(screen.queryByTestId("llm-select-detector")).not.toBeInTheDocument();
    expect(state().digital).not.toHaveProperty("detector");
    await user.click(screen.getByTestId("pipeline-stage-profiling"));
    expect(screen.queryByTestId("llm-select-profiling-usuario")).not.toBeInTheDocument();
  });

  it("shows the profiling model next to the prompt mode, only for LLM prompts", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByTestId("pipeline-stage-profiling"));
    // Not in the stage header any more (16.15).
    expect(screen.queryByTestId("llm-select-profiling")).not.toBeInTheDocument();
    const card = screen
      .getByRole("heading", { name: /1\. Perfilamiento de usuario/ })
      .closest("section")!;
    const fstring = within(card).getByRole("button", { name: "F-string (sin LLM)" });
    await user.click(fstring);
    expect(screen.queryByTestId("llm-select-profiling-usuario")).not.toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: "Prompt (LLM)" }));
    const select = await screen.findByTestId("llm-select-profiling-usuario");
    expect(select).toHaveDisplayValue("Por defecto (default-profiling)");
    await user.selectOptions(select, "preciso");
    expect(state().digital).toEqual({ profiling: "preciso" });
  });

  it("puts the reasoning judge in Evaluación", async () => {
    const user = userEvent.setup();
    render(<Harness evaluation />);
    await user.selectOptions(await screen.findByTestId("llm-select-judge"), "preciso");
    expect(state().digital).toEqual({ judge: "preciso" });
    expect(state().tarjetas).toEqual({});
    expect(state().version.judge).toBeUndefined();
    expect(screen.getByText(/Solo para el segmento Canales digitales/)).toBeInTheDocument();
  });
});
