import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { MultiItemDraftDrawer, type MultiItemDraft } from "@/components/agent/MultiItemDraftDrawer";
import { InWatchlistStepEditor } from "@/components/modelos/feature/InWatchlistStepEditor";

const api = vi.hoisted(() => ({
  confirmFeature: vi.fn(),
  confirmConfiguration: vi.fn(),
  getFeature: vi.fn(),
  getConfiguration: vi.fn(),
}));
vi.mock("@/lib/api/agent.functions", () => ({
  confirmFeatureDraft: (...args: unknown[]) => api.confirmFeature(...args),
  confirmConfigurationDraft: (...args: unknown[]) => api.confirmConfiguration(...args),
  getFeatureDraft: (...args: unknown[]) => api.getFeature(...args),
  getConfigurationDraft: (...args: unknown[]) => api.getConfiguration(...args),
}));
vi.mock("@/lib/api/watchlist.functions", () => ({
  listWatchlists: () =>
    Promise.resolve([
      {
        id: "bl-1",
        name: "Fraude confirmado",
        list_type: "blacklist",
        element_count: 12,
        active: true,
      },
    ]),
}));

const pass = { check: "recipe", status: "PASS", error_code: null, message: null } as const;
const feature = (id: string, name: string, ok: boolean) => ({
  item_id: id,
  item_type: "model_feature" as const,
  verification_status: ok ? ("PASS" as const) : ("FAIL" as const),
  checks: ok
    ? [pass]
    : [
        {
          check: "leakage",
          status: "FAIL" as const,
          error_code: "TARGET_LEAKAGE",
          message: "Target leakage: case.final_label",
        },
      ],
  draft: { name, description: `Mide ${name}`, rationale: "", definition: { recipes: [] } },
});

function featureDraft(count: number, confirmed: Record<string, string> = {}): MultiItemDraft {
  return {
    kind: "feature",
    draft: {
      package_id: "p-1",
      session_id: "s-1",
      status: "SEALED",
      content: {
        items: [
          feature("ok-1", "monto_log", true),
          feature("bad", "fuga", false),
          ...Array.from({ length: count - 2 }, (_, i) => feature(`ok-${i + 2}`, `f_${i}`, true)),
        ],
        tools_used: ["list_alert_schema_fields", "list_watchlists"],
      },
      confirmed_items: confirmed,
    },
  };
}

function Harness({ initial }: { initial: MultiItemDraft }) {
  const [value, setValue] = useState<MultiItemDraft>(initial);
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MultiItemDraftDrawer
        sessionId="s-1"
        value={value}
        open
        onOpenChange={() => undefined}
        onChange={setValue}
      />
    </QueryClientProvider>
  );
}

describe("multi-item agent drafts", () => {
  it("lists every feature, explains failures and paginates long lists", async () => {
    render(<Harness initial={featureDraft(30)} />);
    expect(screen.getByText("Propuesta de 30 features")).toBeInTheDocument();
    expect(screen.getByText(/29 válidas · 1 con problemas · 0 confirmadas/)).toBeInTheDocument();
    expect(
      screen.getByText(/Consultó: list_alert_schema_fields, list_watchlists/),
    ).toBeInTheDocument();
    expect(screen.getByText(/fuga\)?: Target leakage|Lee el desenlace/)).toBeInTheDocument();
    expect(screen.getAllByTestId("draft-item")).toHaveLength(25);
    await userEvent.click(screen.getByRole("button", { name: /Mostrar 5 más/ }));
    expect(screen.getAllByTestId("draft-item")).toHaveLength(30);
  });

  it("confirms only the valid features and refreshes their state", async () => {
    api.confirmFeature.mockResolvedValue({});
    api.getFeature.mockResolvedValue(
      featureDraft(3, { "ok-1": "2026-11-30", "ok-2": "2026-11-30" }).draft,
    );
    render(<Harness initial={featureDraft(3)} />);
    await userEvent.click(screen.getByTestId("confirm-all-valid"));
    await waitFor(() => expect(api.getFeature).toHaveBeenCalled());
    expect(api.confirmFeature.mock.calls.map((call) => call[2])).toEqual(["ok-1", "ok-2"]);
    expect(await screen.findAllByText("Confirmada")).toHaveLength(2);
    expect(screen.getByTestId("confirm-all-valid")).toBeDisabled();
  });

  it("asks for a second click before applying an immediate setting", async () => {
    api.confirmConfiguration.mockResolvedValue({});
    api.getConfiguration.mockImplementation(() => Promise.resolve(configuration.draft));
    const configuration: MultiItemDraft = {
      kind: "configuration",
      draft: {
        package_id: "p-2",
        session_id: "s-1",
        status: "SEALED",
        content: {
          summary: "Bajar el tráfico del agente",
          items: [
            {
              item_id: "op",
              item_type: "configuration_change",
              target: "operation",
              verification_status: "PASS",
              checks: [],
              base_version: "x",
              draft: {
                changes: [
                  {
                    section: "operation",
                    path: "agent_traffic_pct",
                    before: 100,
                    value: 50,
                    reason: "piloto",
                    status: "PASS",
                    error_code: null,
                  },
                ],
              },
            },
          ],
        },
        confirmed_items: {},
      },
    };
    render(<Harness initial={configuration} />);
    const item = screen.getByTestId("draft-item");
    expect(within(item).getByText("Se aplica de inmediato al confirmar.")).toBeInTheDocument();
    expect(within(item).getByText("agent_traffic_pct")).toBeInTheDocument();
    await userEvent.click(within(item).getByRole("button", { name: "Confirmar" }));
    expect(api.confirmConfiguration).not.toHaveBeenCalled();
    await userEvent.click(within(item).getByRole("button", { name: "Sí, aplicar ahora" }));
    await waitFor(() => expect(api.confirmConfiguration).toHaveBeenCalledWith("s-1", "p-2", "op"));
  });
});

describe("in_watchlist step editor", () => {
  it("selects watchlists and warns until the event date is set", async () => {
    const onChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <InWatchlistStepEditor
          step={{ id: "s1", operation: "in_watchlist", watchlist_ids: [] }}
          inputClass=""
          onChange={onChange}
        />
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByLabelText("Usar watchlist Fraude confirmado"));
    expect(onChange).toHaveBeenCalledWith({ watchlist_ids: ["bl-1"] });
    expect(screen.getByText(/puede\s+filtrar información del futuro/)).toBeInTheDocument();
  });
});
