import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TrainingMonitorPanel } from "@/components/modelos/TrainingMonitorPanel";
import type { AsyncOperationResponse } from "@/lib/api/asyncOperations.functions";

const op = (id: string, status: string, createdAt: string) =>
  ({
    id,
    operation_type: "model_training",
    status,
    created_at: createdAt,
    error: status === "FAILED" ? "boom" : null,
    payload: {},
    result: null,
  }) as unknown as AsyncOperationResponse;

describe("TrainingMonitorPanel", () => {
  it("counts a cancelled run as neither completed nor failed", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrainingMonitorPanel
          loading={false}
          operations={[
            op("a", "SUCCEEDED", "2026-12-14T01:00:00Z"),
            op("b", "CANCELLED", "2026-12-14T02:00:00Z"),
            op("c", "FAILED", "2026-12-14T03:00:00Z"),
          ]}
        />
      </QueryClientProvider>,
    );
    const summary = screen.getByRole("region", { name: "Resumen de entrenamientos" });
    const tile = (label: string) => within(summary).getByText(label).parentElement!.textContent;
    expect(tile("Completados")).toContain("1");
    expect(tile("Fallidos")).toContain("1");
  });
});
