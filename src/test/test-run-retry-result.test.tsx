import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RunResultBadge } from "@/components/testing/RunResultBadge";
import { retryTestRunRequest, startTestRunErrorMessage } from "@/components/testing/testRunRetry";
import type { TestRunResponse } from "@/lib/api/testing.functions";

const run = (overrides: Partial<TestRunResponse> = {}): TestRunResponse => ({
  id: "run-1",
  name: "capacitación",
  dataset_name: "capacitacion_calidad",
  status: "COMPLETED",
  total: 10,
  created_at: "2026-12-07T10:00:00Z",
  updated_at: "2026-12-07T10:00:00Z",
  finished_at: null,
  config: {
    prompt_overrides: { classification: "p" },
    model_overrides: {},
    max_feedback_iterations: 2,
    configuration_ref: { configuration_id: "cfg", version: 3 },
    schema_version: null,
  },
  sample_size: null,
  sample_distribution: null,
  succeeded: 10,
  failed: 0,
  result: "success",
  ...overrides,
});

describe("retryTestRunRequest", () => {
  it("resends the original sample size and distribution", () => {
    const distribution = { "no-risk": 0.5, "risk-suspected": 0.3, risk: 0.2 };
    const request = retryTestRunRequest(
      run({ sample_size: 25, sample_distribution: distribution }),
    );

    expect(request.name).toBe("capacitación (reintento)");
    expect(request.sample_size).toBe(25);
    expect(request.sample_distribution).toEqual(distribution);
    expect(request.config?.configuration_ref).toEqual({ configuration_id: "cfg", version: 3 });
    expect(request.config?.max_feedback_iterations).toBe(2);
  });

  it("keeps a natural-distribution sample without inventing a distribution", () => {
    const request = retryTestRunRequest(run({ sample_size: 5 }));

    expect(request.sample_size).toBe(5);
    expect(request).not.toHaveProperty("sample_distribution");
  });

  it("sends no sample for a run over the full dataset", () => {
    const request = retryTestRunRequest(run());

    expect(request).not.toHaveProperty("sample_size");
    expect(request).not.toHaveProperty("sample_distribution");
  });
});

describe("startTestRunErrorMessage", () => {
  it("shows the backend's actionable detail instead of the raw response", () => {
    const detail = "El dataset «big» tiene más de 1000 filas. Indica un tamaño de muestra.";
    const error = new Error(`/api/v0/test-runs -> 422: ${JSON.stringify({ detail })}`);

    expect(startTestRunErrorMessage(error)).toBe(detail);
  });

  it("falls back to the raw message when the body is not JSON", () => {
    const error = new Error("/api/v0/test-runs -> 502: Bad Gateway");

    expect(startTestRunErrorMessage(error)).toBe("/api/v0/test-runs -> 502: Bad Gateway");
  });
});

describe("RunResultBadge", () => {
  it("shows failed with the failed/total counts", () => {
    render(<RunResultBadge result="failed" failed={3} total={10} />);

    const badge = screen.getByTestId("test-run-result");
    expect(badge).toHaveTextContent("failed · 3/10 fallidos");
  });

  it("shows a dash while the run is still processing", () => {
    render(<RunResultBadge result={null} failed={1} total={10} />);

    expect(screen.queryByTestId("test-run-result")).toBeNull();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
