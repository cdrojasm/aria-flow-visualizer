import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FiltroBar, filtroColumns, toggleFiltroSelection } from "@/components/FiltroBar";
import { FiltroEditor } from "@/components/configuracion/filtros/FiltroEditor";
import {
  changesBucketing,
  defaultBuckets,
  draftFromFiltro,
  EMPTY_DRAFT,
  hoursOf,
  labelsFromSegments,
  toBody,
  validateDraft,
} from "@/components/configuracion/filtros/filtroEditorModel";
import { fieldConsumers } from "@/components/configuracion/schema/schemaHelpers";
import {
  FILTRO_SURFACE_LABELS,
  filtroParamValues,
  parseFiltroParam,
  type Filtro,
} from "@/lib/api/filtros.functions";
import { metricsSearchParams } from "@/lib/api/metrics.functions";

const api = vi.hoisted(() => ({
  createFiltro: vi.fn(),
  updateFiltro: vi.fn(),
  listFiltroFields: vi.fn(),
  previewFiltro: vi.fn(),
}));

vi.mock("@/lib/api/filtros.functions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/filtros.functions")>()),
  createFiltro: api.createFiltro,
  updateFiltro: api.updateFiltro,
  listFiltroFields: api.listFiltroFields,
  previewFiltro: api.previewFiltro,
  listFiltros: vi.fn(() => Promise.resolve([])),
}));
vi.mock("@/lib/api/channelLibrary.functions", () => ({
  CHANNEL_LIBRARY_ACTIVE_KEY: ["channelLibrary", "active"],
  listChannelLibraryEntries: () =>
    Promise.resolve([
      { id: "1", code: "GL", name: "Banca en línea", description: "", active: true },
    ]),
}));

const canal: Filtro = {
  id: "f-canal",
  name: "Canal",
  description: "Canal de la transacción",
  binding: {
    field_id: "channel",
    field_name: "channel",
    field_type: "string",
    data_source: "aric",
    field_ds_loc: "channel",
    schema_version: 3,
    roles: ["channel"],
  },
  kind: "category",
  buckets: [],
  categories: ["GL", "APP"],
  labels: { GL: "Banca en línea" },
  label_source: "manual",
  surfaces: ["dashboard", "history"],
  status: "active",
  bucketing_revision: 1,
  counting_since: "2026-12-01T00:00:00Z",
  created_by: "u",
  created_at: null,
  updated_by: "u",
  updated_at: null,
  options: [
    { key: "GL", label: "Banca en línea" },
    { key: "APP", label: "APP" },
    { key: "__other__", label: "Otros" },
    { key: "unknown", label: "Sin dato" },
  ],
};
const franja: Filtro = {
  ...canal,
  id: "f-hora",
  name: "Franja",
  kind: "hour_band",
  categories: [],
  buckets: [{ key: "noche", label: "Noche", start_hour: 22, end_hour: 6 }],
  options: [
    { key: "noche", label: "Noche" },
    { key: "unknown", label: "Sin dato" },
  ],
};

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("estado de URL y parámetros", () => {
  it("lee y escribe filtro=<id>:<bucket> sin duplicados", () => {
    const selection = parseFiltroParam(["f-canal:GL", "f-canal:GL", "f-canal:APP", "bad", "x:"]);
    expect(selection).toEqual({ "f-canal": ["GL", "APP"] });
    expect(filtroParamValues(selection)).toEqual(["f-canal:GL", "f-canal:APP"]);
    expect(parseFiltroParam("f-hora:a:b")).toEqual({ "f-hora": ["a:b"] });
  });

  it("las métricas envían filtro como parámetro repetible", () => {
    const params = metricsSearchParams({ filtros: { "f-canal": ["GL", "APP"] } });
    expect(params.getAll("filtro")).toEqual(["f-canal:GL", "f-canal:APP"]);
  });

  it("modo único reemplaza el otro filtro; modo múltiple los combina", () => {
    const start = { "f-canal": ["GL"] };
    expect(toggleFiltroSelection(start, "f-hora", "noche", "single")).toEqual({
      "f-hora": ["noche"],
    });
    expect(toggleFiltroSelection(start, "f-hora", "noche", "multi")).toEqual({
      "f-canal": ["GL"],
      "f-hora": ["noche"],
    });
    expect(toggleFiltroSelection(start, "f-canal", "GL", "multi")).toEqual({});
  });

  it("el esquema muestra los filtros como consumidores", () => {
    const consumers = fieldConsumers(
      { id: "channel" } as Parameters<typeof fieldConsumers>[0],
      {
        fields: { channel: [{ kind: "filtro", name: "Canal", ref: "f-canal" }] },
      } as unknown as Parameters<typeof fieldConsumers>[1],
      [],
    );
    expect(consumers).toEqual([{ label: "Filtro · Canal", title: "Filtro Canal (f-canal)" }]);
  });
});

describe("FiltroBar", () => {
  beforeEach(() => vi.clearAllMocks());

  it("muestra etiquetas y emite la selección", async () => {
    const u = userEvent.setup();
    const onChange = vi.fn();
    render(
      wrap(
        <FiltroBar
          surface="dashboard"
          mode="single"
          value={{}}
          onChange={onChange}
          filtros={[canal, franja]}
        />,
      ),
    );
    await u.click(screen.getByRole("button", { name: "Filtro Canal" }));
    await u.click(await screen.findByRole("option", { name: "Banca en línea" }));
    expect(onChange).toHaveBeenCalledWith({ "f-canal": ["GL"] });
  });

  it("resume la selección y avisa que se corta por un filtro a la vez", () => {
    render(
      wrap(
        <FiltroBar
          surface="dashboard"
          mode="single"
          value={{ "f-canal": ["GL"] }}
          onChange={vi.fn()}
          filtros={[canal, franja]}
        />,
      ),
    );
    expect(screen.getByTestId("filtro-f-canal")).toHaveTextContent("Canal: Banca en línea");
    expect(screen.getByText(/un filtro a la vez/)).toBeInTheDocument();
  });

  it("estado vacío con enlace solo para quien gestiona filtros", () => {
    const { rerender } = render(
      wrap(
        <FiltroBar surface="monitor" mode="single" value={{}} onChange={vi.fn()} filtros={[]} />,
      ),
    );
    expect(screen.getByTestId("filtros-empty")).toHaveTextContent("No hay filtros");
    expect(screen.queryByRole("link")).toBeNull();
    rerender(
      wrap(
        <FiltroBar
          surface="monitor"
          mode="single"
          value={{}}
          onChange={vi.fn()}
          filtros={[]}
          canManage
        />,
      ),
    );
    expect(screen.getByRole("link", { name: /Configuración → Filtros/ })).toHaveAttribute(
      "href",
      "/configuracion?tab=filtros",
    );
  });

  it("la vista En proceso es una de las superficies que puede configurar el manager", () => {
    expect(FILTRO_SURFACE_LABELS.queue).toBe("En proceso");
  });

  it("las columnas de tabla muestran la etiqueta del bucket o un guion", () => {
    const [column] = filtroColumns<{ filter_values?: Record<string, string> }>([canal]);
    render(<div>{column.render({ filter_values: { "f-canal": "__other__" } })}</div>);
    expect(screen.getByText("Otros")).toBeInTheDocument();
    render(<div>{column.render({})}</div>);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});

describe("modelo del editor", () => {
  it("valida rangos solapados y franjas que cruzan la medianoche", () => {
    const ranges = {
      ...EMPTY_DRAFT,
      name: "Monto",
      fieldId: "monto",
      kind: "numeric_range" as const,
      surfaces: ["dashboard" as const],
      buckets: [
        { key: "a", label: "A", min: null, max: 100 },
        { key: "b", label: "B", min: 50, max: null },
      ],
    };
    expect(validateDraft(ranges)).toContain(
      "Los rangos se solapan: cada valor debe caer en un solo rango.",
    );
    expect(validateDraft({ ...ranges, buckets: defaultBuckets("numeric_range") })).toEqual([]);
    expect(hoursOf(22, 6)).toEqual([22, 23, 0, 1, 2, 3, 4, 5].sort((x, y) => x - y));
    const bands = {
      ...ranges,
      kind: "hour_band" as const,
      buckets: [
        { key: "noche", label: "Noche", start_hour: 22, end_hour: 6 },
        { key: "madrugada", label: "Madrugada", start_hour: 0, end_hour: 4 },
      ],
    };
    expect(validateDraft(bands)).toContain(
      "Las franjas horarias se solapan: cada hora debe caer en una sola.",
    );
    expect(validateDraft({ ...bands, buckets: defaultBuckets("hour_band") })).toEqual([]);
  });

  it("toma etiquetas de Segmentos y detecta cambios de agrupación", () => {
    expect(labelsFromSegments(["gl", "XX"], [{ code: "GL", name: "Banca en línea" }])).toEqual({
      gl: "Banca en línea",
    });
    const draft = draftFromFiltro(canal);
    expect(changesBucketing(canal, { ...draft, labels: { GL: "Otro nombre" } })).toBe(false);
    expect(changesBucketing(canal, { ...draft, categories: ["GL"] })).toBe(true);
    expect(toBody({ ...draft, labels: { GL: "Banca", APP: " " } }).labels).toEqual({
      GL: "Banca",
    });
  });
});

describe("FiltroEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listFiltroFields.mockResolvedValue([
      {
        field_id: "channel",
        field: "channel",
        field_name: "channel",
        type: "string",
        schema_version: 3,
        kinds: ["category"],
        reason: null,
      },
      {
        field_id: "customer_id",
        field: "customer_id",
        field_name: "customer_id",
        type: "string",
        schema_version: 3,
        kinds: [],
        reason: "identifica a una persona",
      },
    ]);
    api.previewFiltro.mockResolvedValue({
      field_id: "channel",
      field: "channel",
      type: "string",
      alerts_examined: 10,
      present: 9,
      top_values: [
        { value: "GL", count: 6 },
        { value: "APP", count: 3 },
      ],
      numeric_min: null,
      numeric_max: null,
      hour_histogram: [],
      buckets: [],
    });
    api.createFiltro.mockResolvedValue(canal);
  });

  it("recorre los pasos con vista previa y crea el filtro", async () => {
    const u = userEvent.setup();
    const onClose = vi.fn();
    render(wrap(<FiltroEditor open filtro={null} onClose={onClose} />));
    await u.type(screen.getByLabelText("Nombre del filtro"), "Canal");
    const select = await screen.findByLabelText("Campo del esquema");
    await waitFor(() => expect(screen.getByRole("option", { name: /customer_id/ })).toBeDisabled());
    await u.selectOptions(select, "channel");
    expect(await screen.findByTestId("filtro-field-sample")).toHaveTextContent("9 de 10");
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await u.click(screen.getByRole("button", { name: "Categoría" }));
    expect(screen.getByRole("button", { name: "GL" })).toHaveAttribute("aria-pressed", "true");
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await u.click(screen.getByLabelText("Desde la biblioteca de Segmentos"));
    const fromSegments = screen.getByRole("button", { name: "Tomar nombres de Segmentos" });
    await waitFor(() => expect(fromSegments).toBeEnabled());
    await u.click(fromSegments);
    expect(screen.getByLabelText("Etiqueta de GL")).toHaveValue("Banca en línea");
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    await u.click(screen.getByLabelText("Dashboard"));
    await u.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText(/cuenta las alertas desde que se activa/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Crear filtro" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.createFiltro).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Canal",
        field_id: "channel",
        kind: "category",
        categories: ["GL", "APP"],
        labels: { GL: "Banca en línea" },
        label_source: "segments",
        surfaces: ["dashboard"],
        active: true,
      }),
    );
  });

  it("pide confirmación al cerrar con cambios sin guardar", async () => {
    const u = userEvent.setup();
    const onClose = vi.fn();
    render(wrap(<FiltroEditor open filtro={null} onClose={onClose} />));
    expect(screen.getByTestId("side-drawer")).toHaveTextContent("Nuevo filtro");
    await u.type(screen.getByLabelText("Nombre del filtro"), "Canal");
    await u.click(screen.getByRole("button", { name: "Cerrar panel" }));
    expect(onClose).not.toHaveBeenCalled();
    await u.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("cierra sin preguntar si no hubo cambios al editar", async () => {
    const u = userEvent.setup();
    const onClose = vi.fn();
    render(wrap(<FiltroEditor open filtro={canal} onClose={onClose} />));
    await u.click(screen.getByRole("button", { name: "Cerrar panel" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("muestra el 409 del backend en español", async () => {
    api.updateFiltro.mockRejectedValue(
      new Error('/api/v0/filtros -> 409: {"detail": "Ya existe un filtro llamado «Canal»"}'),
    );
    const u = userEvent.setup();
    render(wrap(<FiltroEditor open filtro={canal} onClose={vi.fn()} />));
    // Editing: jump to the last step through the stepper.
    await u.click(await screen.findByRole("button", { name: /5\. Activar/ }));
    await u.click(screen.getByRole("button", { name: "Guardar filtro" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ya existe un filtro llamado «Canal»",
    );
  });
});
