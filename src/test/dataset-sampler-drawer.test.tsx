import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { DatasetSamplerDrawer } from "@/components/datasets/DatasetSamplerDrawer";
import { DEFAULT_DATASET_SAMPLER_CONFIG } from "@/lib/api/datasetSampler.functions";

const baseConfig = (name: string, extra: Record<string, unknown> = {}) => ({
  ...DEFAULT_DATASET_SAMPLER_CONFIG,
  dataset_name: name,
  configured: false,
  updated_at: null,
  updated_by: "",
  last_run: null,
  ...extra,
});

let saved: { dataset_names: string[]; config: Record<string, unknown> } | null = null;
let previewBody: { config: Record<string, unknown> | null } | null = null;
let configured = false;

const server = setupServer(
  http.get("*/api/v0/datasets", () =>
    HttpResponse.json([
      { name: "ds-a", row_count: 10 },
      { name: "ds-b", row_count: 20 },
    ]),
  ),
  http.get("*/api/v0/datasets/sampler-options", () =>
    HttpResponse.json({
      strata_fields: ["channel", "risk_band"],
      schema_configuration: {
        initial_mark_fields: [{ field: "mark", type: "string", description: "" }],
        initial_marking_date_fields: [{ field: "mark_at", type: "datetime", description: "" }],
        target_fields: [{ field: "outcome", type: "string", description: "" }],
        marking_date_fields: [{ field: "marked_on", type: "datetime", description: "" }],
        mapping: {
          initial_mark_field: "",
          initial_marking_date_field: "",
          target_field: "",
          marking_date_field: "",
          label_value_mapping: {},
        },
      },
    }),
  ),
  http.get("*/api/v0/datasets/ds-a/sampler", () =>
    HttpResponse.json(
      configured
        ? baseConfig("ds-a", {
            configured: true,
            enabled: true,
            strata: ["channel"],
            updated_by: "boss@x",
            updated_at: "2026-11-01T10:00:00Z",
            last_run: {
              snapshot_id: "snap1",
              completed_at: "2026-11-02T10:00:00Z",
              period_start: "2026-10-01",
              period_end: "2026-10-30",
              matured_alert_count: 1234,
              partition_counts: { training: 60, validation: 20, test: 20, final: 5 },
              strata_counts: {},
              dataset_refs: { all: "ds-a-sample-snap1" },
              trigger: "manual",
            },
          })
        : baseConfig("ds-a"),
    ),
  ),
  http.put("*/api/v0/datasets/sampler-configs", async ({ request }) => {
    saved = (await request.json()) as typeof saved;
    return HttpResponse.json(
      saved!.dataset_names.map((name) => baseConfig(name, { configured: true })),
    );
  }),
  http.post("*/api/v0/datasets/ds-a/sampler/preview", async ({ request }) => {
    previewBody = (await request.json()) as typeof previewBody;
    return HttpResponse.json({
      eligible_alerts: 300,
      estimated_sample_size: 120,
      counts_by_stratum: { app: 200, web: 100 },
      active_triggers: ["periodic"],
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  saved = null;
  previewBody = null;
  configured = false;
});
afterAll(() => server.close());

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DatasetSamplerDrawer datasetName="ds-a" open onClose={() => {}} />
    </QueryClientProvider>,
  );
}

describe("DatasetSamplerDrawer", () => {
  it("guarda una configuración nueva en varios datasets con sus criterios", async () => {
    const user = userEvent.setup();
    show();

    await screen.findByText(/sin configuración guardada/i);
    await user.click(await screen.findByLabelText("Estrato channel"));
    await user.click(screen.getByLabelText("Muestreo activo"));
    await user.click(screen.getByLabelText("Aplicar a ds-b"));
    await user.click(screen.getByRole("button", { name: "Guardar en 2 datasets" }));

    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved!.dataset_names).toEqual(["ds-a", "ds-b"]);
    expect(saved!.config).toMatchObject({
      enabled: true,
      strata: ["channel"],
      mapping: null,
      train_proportion: 0.6,
    });
    expect(await screen.findByText(/guardada en 2 datasets/i)).toBeInTheDocument();
  });

  it("valida que las proporciones sumen 100% y bloquea el guardado", async () => {
    const user = userEvent.setup();
    show();

    const train = await screen.findByLabelText("Entrenamiento (%)");
    await user.clear(train);
    await user.type(train, "90");

    expect(await screen.findByRole("alert")).toHaveTextContent(/deben sumar 100%/);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Calcular vista previa" })).toBeDisabled();
  });

  it("calcula la vista previa con el borrador y muestra la última ejecución", async () => {
    configured = true;
    const user = userEvent.setup();
    show();

    expect(await screen.findByText(/1\.234 alertas maduras/)).toBeInTheDocument();
    expect(screen.getByText("ds-a-sample-snap1")).toBeInTheDocument();
    expect(screen.getByText("Muestreo activo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ejecutar ahora" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Calcular vista previa" }));

    expect(await screen.findByText("120")).toBeInTheDocument();
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(previewBody!.config).toMatchObject({ strata: ["channel"], enabled: true });
  });

  it("permite un mapeo propio con sus valores de etiqueta", async () => {
    const user = userEvent.setup();
    show();

    await user.click(await screen.findByLabelText("Mapeo propio"));
    await user.click(screen.getByRole("button", { name: "Agregar valor" }));
    await user.type(screen.getByLabelText("Valor de etiqueta 1"), "fraude");
    await user.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved!.config.mapping).toMatchObject({
      label_value_mapping: { fraude: "fraud" },
    });
  });
});
