import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { AgentSettingsPanel } from "@/components/configuracion/AgentSettingsPanel";

vi.mock("@/hooks/useRole", () => ({ useRole: () => ({ user: { id: "me" }, role: "manager" }) }));

const settings = {
  assistant_enabled: true,
  assistant_max_message_chars: 8000,
  assistant_max_messages_per_session: 100,
  max_sessions_per_user: 5,
  chat_retention_days: 730,
  assistant_chat_llm: null,
  agent_drafts_llm: null,
  optimizer_enabled: false,
  optimizer_llm: "rapido",
  optimizer_max_concurrent_sessions: 2,
  optimizer_max_concurrent_runs: 6,
  optimizer_max_parallel_experiments: 3,
  optimizer_max_candidates_per_session: 10,
  optimizer_session_budget_ceiling_tokens: 100000,
  optimizer_session_budget_ceiling_usd: 50,
  optimizer_session_budget_ceiling_seconds: 43200,
  optimizer_budget_renewal_requires_approval: true,
  optimizer_max_budget_renewals: 0,
  optimizer_iterations_without_improvement: 3,
  optimizer_stop_on_critical_failure: true,
  optimizer_max_retryable_failures: 2,
  objective_precision_floor: 0.9,
  objective_minimum_support_per_segment: 100,
  objective_minimum_count_to_publish_aggregates: 20,
  objective_minimum_mature_alert_coverage_pct: 80,
  sampler_enabled: false,
  sampler_period_trigger_enabled: true,
  sampler_period_trigger_interval_days: 7,
  sampler_volume_trigger_enabled: false,
  sampler_statistical_trigger_enabled: false,
  sampler_statistical_trigger_threshold: 0,
  sampler_cooldown_days: 7,
  sampler_period_days: 30,
  sampler_volume_threshold: 10000,
  sampler_error_margin_pct: 5,
  sampler_confidence_pct: 95,
  sampler_strata: [],
  sampler_minimum_per_stratum: 100,
  sampler_fraud_oversampling_ratio: 1,
  sampler_train_proportion: 0.6,
  sampler_validation_proportion: 0.2,
  sampler_test_proportion: 0.2,
  sampler_seed_policy: "fixed_per_sample",
  sampler_max_retained_samples: 12,
  sampler_compatible_schema_versions: [],
};

let saved: Record<string, unknown> | null = null;
const server = setupServer(
  http.get("*/api/v0/assistant-optimizer-settings", () => HttpResponse.json(settings)),
  http.put("*/api/v0/assistant-optimizer-settings", async ({ request }) => {
    saved = ((await request.json()) as { settings: Record<string, unknown> }).settings;
    return HttpResponse.json(saved);
  }),
  http.get("*/api/v0/assistant-optimizer-settings/changes", () => HttpResponse.json([])),
  http.get("*/api/v0/assistant-optimizer-settings/sampler/fields", () => HttpResponse.json([])),
  http.get("*/api/v0/assistant-optimizer-settings/sampler/schema-configuration", () =>
    HttpResponse.json({
      initial_mark_fields: [],
      initial_marking_date_fields: [],
      target_fields: [],
      marking_date_fields: [],
      mapping: {
        initial_mark_field: "",
        initial_marking_date_field: "",
        target_field: "",
        marking_date_field: "",
        label_value_mapping: {},
      },
    }),
  ),
  http.get("*/api/v0/llm-catalog", () =>
    HttpResponse.json({
      entries: [
        { name: "rapido", deployment: "gpt-fast" },
        { name: "preciso", deployment: "gpt-big" },
      ],
      elements: ["assistant_chat", "agent_drafts", "optimizer"].map((element) => ({
        element,
        group: "support",
        default_deployment: `default-${element}`,
      })),
    }),
  ),
);
beforeAll(() => server.listen());
afterEach(() => {
  server.resetHandlers();
  saved = null;
});
afterAll(() => server.close());

function renderPanel() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AgentSettingsPanel />
    </QueryClientProvider>,
  );
}

describe("Asistente y optimizador: sub-pestañas y modelos globales", () => {
  it("separa el agente optimizador del asistente ARIA", async () => {
    const user = userEvent.setup();
    renderPanel();
    const tabs = await screen.findByRole("navigation", { name: "Asistente y optimizador" });
    expect(within(tabs).getByRole("button", { name: "Agente optimizador" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByTestId("agent-settings-section-optimizer")).toBeInTheDocument();
    expect(screen.queryByTestId("agent-settings-section-sampler")).not.toBeInTheDocument();
    expect(screen.queryByTestId("agent-settings-section-assistant")).not.toBeInTheDocument();
    expect(await screen.findByTestId("llm-select-optimizer")).toHaveValue("rapido");
    expect(screen.queryByTestId("llm-select-assistant_chat")).not.toBeInTheDocument();

    const optimizerSections = screen.getByRole("navigation", {
      name: "Secciones del agente optimizador",
    });
    expect(within(optimizerSections).getByRole("button", { name: "General" })).toBeVisible();
    expect(
      within(optimizerSections).getByRole("button", { name: "Muestreo de datos" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Ver auditoría de ajustes del optimizador" }),
    ).toHaveAttribute("href", "/auditoria?entity_type=assistant_optimizer_settings");
    await user.click(within(optimizerSections).getByRole("button", { name: "Muestreo de datos" }));
    expect(screen.getByTestId("agent-settings-section-sampler")).toBeInTheDocument();
    expect(screen.queryByTestId("agent-settings-section-optimizer")).not.toBeInTheDocument();
    await user.click(within(optimizerSections).getByRole("button", { name: "General" }));
    expect(screen.getByTestId("agent-settings-section-optimizer")).toBeInTheDocument();

    await user.click(within(tabs).getByRole("button", { name: "Asistente ARIA" }));
    expect(screen.getByTestId("agent-settings-section-assistant")).toBeInTheDocument();
    expect(screen.queryByTestId("agent-settings-section-optimizer")).not.toBeInTheDocument();
    expect(await screen.findByTestId("llm-select-assistant_chat")).toHaveValue("");
    expect(screen.getByTestId("llm-select-agent_drafts")).toBeInTheDocument();
    expect(screen.queryByTestId("llm-select-optimizer")).not.toBeInTheDocument();
  });

  it("guarda el modelo del asistente como ajuste global de la sección", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(await screen.findByRole("button", { name: "Asistente ARIA" }));
    await user.selectOptions(await screen.findByTestId("llm-select-assistant_chat"), "preciso");
    const section = screen.getByTestId("agent-settings-section-assistant");
    await user.click(within(section).getByRole("button", { name: /Guardar sección/ }));
    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved).toMatchObject({
      assistant_chat_llm: "preciso",
      agent_drafts_llm: null,
      // Other sections keep their stored values.
      optimizer_llm: "rapido",
    });
  });

  it("explica cada ajuste y avisa de los que no hacen lo que su nombre dice", async () => {
    const user = userEvent.setup();
    renderPanel();
    const tokens = await screen.findByLabelText("Tope de presupuesto por tokens");
    expect(tokens).toHaveValue(100000);
    expect(screen.getByText(/no cuenta tokens reales/)).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Información: Tope de presupuesto por tokens" }),
    );
    const help = await screen.findByRole("dialog");
    expect(within(help).getByText("1 a 10000000 tokens")).toBeVisible();
    expect(within(help).getByText("100000 tokens")).toBeVisible();
    expect(within(help).getByText(/No limita el gasto en tokens/)).toBeVisible();
  });

  it("ofrece ayuda en cada control de las tres vistas", async () => {
    const user = userEvent.setup();
    renderPanel();
    const helpButtons = () => screen.getAllByRole("button", { name: /^Información: / });
    await screen.findByTestId("llm-select-optimizer");
    // Modelo, 3 interruptores, 10 números del optimizador y 4 del objetivo.
    expect(helpButtons()).toHaveLength(18);
    await user.click(screen.getByRole("button", { name: "Muestreo de datos" }));
    // 4 interruptores, 13 números, versiones, semilla, campos y 5 del esquema.
    expect(helpButtons()).toHaveLength(25);
    await user.click(screen.getByRole("button", { name: "Asistente ARIA" }));
    await screen.findByTestId("llm-select-assistant_chat");
    // 2 modelos, 1 interruptor y 4 números.
    expect(helpButtons()).toHaveLength(7);
  });
});
