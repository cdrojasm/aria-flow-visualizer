import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OperationsPanel } from "@/components/configuracion/OperationsPanel";
import { formatOperationsDateTime } from "@/lib/operationsTime";

const api = vi.hoisted(() => ({
  getOperationalSettings: vi.fn(),
  getOperationsCapacity: vi.fn(),
  listOperationalSettingsHistory: vi.fn(),
  updateOperationalSettings: vi.fn(),
  listResolutionMethods: vi.fn(),
}));

vi.mock("@/lib/api/operations.functions", () => ({
  getOperationalSettings: api.getOperationalSettings,
  getOperationsCapacity: api.getOperationsCapacity,
  listOperationalSettingsHistory: api.listOperationalSettingsHistory,
  updateOperationalSettings: api.updateOperationalSettings,
}));

vi.mock("@/lib/api/resolutionMethod.functions", () => ({
  listResolutionMethods: api.listResolutionMethods,
}));

vi.mock("@/hooks/useRole", () => ({
  useRole: () => ({ user: { email: "ops@bbva.test" } }),
}));

const settings = {
  agentEnabled: true,
  agentTrafficPct: 100,
  analystEnabled: true,
  voicebotEnabled: true,
  voicebotMaxConcurrentCalls: 40,
  analystCapacity: {
    profiles: [{ id: "p", name: "Base", description: "", hourly: Array(24).fill(1) }],
    defaultProfileId: "p",
    dayOverrides: {},
  },
  queueMaxLifetimeValue: 60,
  queueMaxLifetimeUnit: "minutes" as const,
  queueDiscardAmountThreshold: 0,
  queueRuleFilterEnabled: false,
  queueRuleFilterMode: "belongs" as const,
  queueAllowedTriggeredRules: [],
  queueDiscardBehavior: { resolutionTag: "block_soft", resolutionMethodId: null },
  escalatedOverdueMinutes: 30,
  escalatedAutoCloseMinutes: 0,
  stuckOverdueMinutes: 60,
  stuckAutoCloseMinutes: 0,
  amountTiers: [{ code: "all", label: "Todos", minInclusive: 0, maxExclusive: null }],
  reasoningEvaluationSampleRate: 0.05,
  maturingDays: 4,
  expectedCoveragePct: 98,
  stableMonths: 6,
  passthrough: {
    max_instances: 8,
    auto_scale: true,
    max_test_instances: 4,
    max_concurrent_experiments: 3,
    experiment_timeout_minutes: 30,
    max_stored_test_runs: 20,
    test_cleanup_policy: "oldest" as const,
  },
};

function OperationsPanelHarness({ scheduledApplyAt }: { scheduledApplyAt?: string }) {
  const [bottomBar, setBottomBar] = useState<ReactNode>(null);
  return (
    <>
      <OperationsPanel onBottomBarChange={setBottomBar} scheduledApplyAt={scheduledApplyAt} />
      <div role="region" aria-label="Acciones de operación">
        {bottomBar}
      </div>
    </>
  );
}

function renderOperationsPanel(scheduledApplyAt?: string) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <OperationsPanelHarness scheduledApplyAt={scheduledApplyAt} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.getOperationalSettings.mockResolvedValue(structuredClone(settings));
  api.getOperationsCapacity.mockResolvedValue({
    analysts: { available: 1, status: "available", total: 1 },
    voicebot: { available: 1, status: "available", total: 1 },
    bidi: { available: 0, status: "unavailable", total: null },
    updated_at: "2026-10-01T00:00:00Z",
  });
  api.listOperationalSettingsHistory.mockResolvedValue([]);
  api.listResolutionMethods.mockResolvedValue([]);
});

describe("barra inferior de Operación", () => {
  it("shows save and discard actions in the bottom bar", async () => {
    renderOperationsPanel();

    const bottomBar = await screen.findByRole("region", { name: "Acciones de operación" });
    expect(
      await within(bottomBar).findByRole("button", { name: /Guardar y aplicar/ }),
    ).toBeDisabled();
    expect(within(bottomBar).getByRole("button", { name: "Descartar" })).toBeDisabled();
    const saveButtons = screen.getAllByRole("button", { name: /Guardar y aplicar/ });
    expect(saveButtons).toHaveLength(1);
    expect(bottomBar).toContainElement(saveButtons[0]);
  });

  it("shows the current Bogotá time and the next window application", async () => {
    renderOperationsPanel("2026-12-10T10:30");

    const bottomBar = await screen.findByRole("region", { name: "Acciones de operación" });
    expect(
      await within(bottomBar).findByText(/Hora de operación \(Bogotá\): \d{2}:\d{2}/),
    ).toBeInTheDocument();
    expect(
      await within(bottomBar).findByText(/Próxima aplicación en ventana: 10 dic 2026, 10:30/),
    ).toBeInTheDocument();
  });

  it("interprets scheduled wall-clock values in Bogotá time", () => {
    expect(formatOperationsDateTime("2026-12-10T10:30")).toBe("10 dic 2026, 10:30");
  });
});
