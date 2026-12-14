import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { OperationsPanel } from "@/components/configuracion/OperationsPanel";

vi.mock("@/hooks/useRole", () => ({
  useRole: () => ({
    user: {
      id: "u1",
      email: "ops@bbva.test",
      name: "Ops",
      role: "channel_manager",
      permissions: ["configuration", "audit"],
    },
    role: "channel_manager",
    signIn: vi.fn(),
    logout: vi.fn(),
  }),
}));

const settings = {
  agent_enabled: true,
  agent_traffic_pct: 100,
  analyst_enabled: true,
  voicebot_enabled: true,
  max_instances: 8,
  auto_scale: true,
  voicebot_max_concurrent_calls: 40,
  analyst_capacity: {
    profiles: [{ id: "p", name: "Base", description: "", hourly: Array(24).fill(1) }],
    default_profile_id: "p",
    day_overrides: {},
  },
  queue_max_lifetime_value: 60,
  queue_max_lifetime_unit: "minutes",
  queue_rule_filter_enabled: false,
  queue_rule_filter_mode: "belongs",
  queue_allowed_triggered_rules: [],
  queue_discard_behavior: { resolution_tag: "block_soft", resolution_method_id: null },
  max_test_instances: 4,
  max_concurrent_experiments: 3,
  experiment_timeout_minutes: 30,
  max_stored_test_runs: 20,
  test_cleanup_policy: "oldest",
  reasoning_evaluation_sample_rate: 0.05,
  maturing_days: 4,
  expected_coverage_pct: 98,
  stable_months: 6,
  table_filters: {} as Record<string, string[]>,
};

let putBody: { settings: typeof settings } | undefined;
const server = setupServer(
  http.get("*/api/v0/operational-settings", () => HttpResponse.json(settings)),
  http.get("*/api/v0/operations/capacity", () =>
    HttpResponse.json({
      analysts: { available: 1, status: "available", total: 1 },
      voicebot: { available: 1, status: "available", total: 1 },
      bidi: { available: 0, status: "unavailable", total: null },
      updated_at: "2026-10-01T00:00:00Z",
    }),
  ),
  http.get("*/api/v0/resolution-methods", () => HttpResponse.json([])),
  http.get("*/api/v0/tags", () => HttpResponse.json([])),
  http.put("*/api/v0/operational-settings", async ({ request }) => {
    putBody = (await request.json()) as { settings: typeof settings };
    return HttpResponse.json(putBody.settings);
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("Operación → panel", () => {
  it("explains each maturation setting, links to the audit log and saves the table filters", async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <OperationsPanel />
      </QueryClientProvider>,
    );
    await screen.findByText("Filtros por tabla");
    expect(screen.queryByText("Evaluación de razonamiento")).not.toBeInTheDocument();
    expect(screen.getByText(/Solo informativo: ningún cálculo ni filtro lo usa/)).toBeVisible();
    expect(screen.queryByText("Rangos de monto")).not.toBeInTheDocument();
    expect(screen.queryByText("Historial de cambios")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Auditoría" })).toHaveAttribute(
      "href",
      "/auditoria?entity_type=operational_settings",
    );

    const save = screen.getByRole("button", { name: /Guardar y aplicar/ });
    await user.click(screen.getByLabelText("Dashboard · distribución por dimensión: Canal"));
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    await waitFor(() => expect(putBody).toBeDefined());
    expect(putBody!.settings).not.toHaveProperty("amount_tiers");
    expect(putBody!.settings.table_filters["dashboard.distribution"]).toEqual([
      "segment",
      "channel",
      "resolution_method",
      "configuration_id",
    ]);
  });
});
