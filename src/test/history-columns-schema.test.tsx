import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { defaultToolPickerFields, type ToolPickerFields } from "@/data/configs";
import { AgentToolsSection } from "@/components/configuracion/shared/AgentToolsSection";

const field = (name: string, isHistory = true) => ({
  id: name,
  data_source: "host" as const,
  field: name,
  field_name: name === "amount" ? "Monto" : name,
  field_ds_loc: name,
  type: "string" as const,
  is_alert: false,
  is_mandatory: false,
  is_history: isHistory,
  is_core: false,
  is_label: false,
  is_sensible: false,
  sensitivity_strategy: null,
  group: "Historial",
  description: "",
  use_locale: false,
  locale_type: null,
});

const server = setupServer(
  http.get("*/api/v0/alert-schema/active", () =>
    HttpResponse.json({
      version: 4,
      status: "active",
      fields: [
        field("event_time"),
        field("amount"),
        field("risk_score"),
        field("customer_id", false),
      ],
      field_roles: {},
      proposed_by: null,
      proposed_at: null,
      approved_by: null,
      approved_at: null,
      impact_acknowledged: true,
      based_on_version: null,
      comparison: {},
      impact: [],
    }),
  ),
  http.get("*/api/v0/models", () => HttpResponse.json([])),
  http.get("*/api/v0/watchlists", () => HttpResponse.json([])),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("columnas del análisis de historial", () => {
  it("deriva las disponibles del esquema activo y permite quitar columnas guardadas obsoletas", async () => {
    let saved: ToolPickerFields = {
      ...defaultToolPickerFields(),
      delegatedResearch: {
        ...defaultToolPickerFields().delegatedResearch,
        historyPandas: {
          ...defaultToolPickerFields().delegatedResearch.historyPandas,
          enabled: true,
          allowedColumns: ["amount", "removed_field"],
        },
      },
    };

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AgentToolsSection
          value={saved}
          onChange={(next) => {
            saved = next;
          }}
          pool={[]}
          description="Configuración del agente"
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole("button", { name: "risk_score" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Monto" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "customer_id" })).toBeNull();

    const obsolete = await screen.findByRole("button", { name: /removed_field.*quitar/ });
    expect(obsolete).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(obsolete);
    expect(saved.delegatedResearch.historyPandas.allowedColumns).toEqual(["amount"]);
  });
});
