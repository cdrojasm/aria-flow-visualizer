import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertSchemaEditor } from "@/components/configuracion/schema/AlertSchemaEditor";
import { importSchemaCsv } from "@/components/configuracion/schema/schemaCsv";
import { UsedByCell } from "@/components/configuracion/schema/SchemaFieldsTable";
import {
  fieldIdentityErrors,
  humanError,
  isStaleSchemaError,
} from "@/components/configuracion/schema/schemaHelpers";
import { ActiveSchemaBlock } from "@/components/configuracion/SegmentStageJsonInspector";
import type { AlertSchemaField, AlertSchemaVersion } from "@/lib/api/alertSchema.functions";

const field = (id: string, over: Partial<AlertSchemaField> = {}): AlertSchemaField => ({
  id,
  data_source: "aric",
  field: id,
  field_name: id,
  field_ds_loc: `payload.${id}`,
  type: "string",
  is_alert: true,
  is_mandatory: false,
  is_history: false,
  is_core: false,
  is_label: false,
  is_sensible: false,
  sensitivity_strategy: null,
  group: "",
  description: "",
  use_locale: false,
  locale_type: null,
  ...over,
});

const base = {
  proposed_by: null,
  proposed_at: null,
  approved_by: null,
  approved_at: null,
  impact_acknowledged: false,
  comparison: {},
  impact: [],
};
const fields = [
  field("event_id"),
  field("event_time", { type: "datetime" }),
  field("event_type"),
  field("entrypoint"),
  field("customer_id"),
  field("monto", { type: "number" }),
];
const roles = {
  event_id: "event_id",
  event_time: "event_time",
  event_type: "event_type",
  entrypoint: "entrypoint",
  customer_id: "customer_id",
};
// Three versions: the active v3 is itself based on v2 (the case that broke 17.2).
const v2: AlertSchemaVersion = {
  ...base,
  version: 2,
  status: "historical",
  fields,
  field_roles: roles,
  based_on_version: 1,
};
const v3: AlertSchemaVersion = { ...v2, version: 3, status: "active", based_on_version: 2 };
const staleDraft: AlertSchemaVersion = { ...v2, version: 4, status: "draft", based_on_version: 2 };

const api = vi.hoisted(() => ({
  versions: [] as unknown[],
  save: vi.fn(),
}));
vi.mock("@/hooks/useRole", () => ({ useRole: () => ({ user: { id: "me" }, role: "manager" }) }));
vi.mock("@/lib/api/alertSchema.functions", () => ({
  getActiveAlertSchema: () => Promise.resolve(v3),
  listAlertSchemaVersions: () => Promise.resolve(api.versions),
  getAlertSchemaUsage: () => Promise.reject(new Error("sin endpoint")),
  listAlertSchemaSuggestions: () => Promise.resolve([]),
  getAlertSchemaPresence: () => Promise.resolve(null),
  saveAlertSchemaDraft: (args: unknown) => api.save(args),
  proposeAlertSchema: vi.fn(),
  approveAlertSchema: vi.fn(),
  rejectAlertSchema: vi.fn(),
}));

function renderEditor() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AlertSchemaEditor />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.versions = [v2, v3];
  api.save.mockReset();
  api.save.mockImplementation(({ data }: { data: Partial<AlertSchemaVersion> }) =>
    Promise.resolve({ ...v3, ...data, version: 5, status: "draft" }),
  );
});

describe("borrador desde la activa (17.2)", () => {
  it("se basa en la versión activa y no reutiliza su número", async () => {
    const u = userEvent.setup();
    renderEditor();
    await u.click(await screen.findByRole("button", { name: "Editar borrador" }));
    expect(screen.getByText(/Vista: borrador nuevo · Base: v3/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Campos" }));
    await u.type(screen.getByRole("textbox", { name: "Nombre monto" }), "!");
    await u.click(screen.getByRole("button", { name: "Guardar borrador" }));
    expect(api.save).toHaveBeenCalledTimes(1);
    const { data } = api.save.mock.calls[0][0];
    expect(data.version).toBeNull();
    expect(data.based_on_version).toBe(3);
  });

  it("un borrador guardado que quedó atrás ofrece empezar de nuevo desde la activa", async () => {
    api.versions = [v2, v3, staleDraft];
    const u = userEvent.setup();
    renderEditor();
    await screen.findByRole("option", { name: "v4 · Borrador" });
    await u.selectOptions(screen.getByRole("combobox", { name: "Versión del esquema" }), "4");
    const banner = await screen.findByTestId("schema-stale-draft");
    expect(banner).toHaveTextContent("se basa en v2, pero la versión activa es v3");
    await u.click(within(banner).getByRole("button", { name: "Empezar de nuevo desde la activa" }));
    expect(screen.queryByTestId("schema-stale-draft")).toBeNull();
    await u.click(screen.getByRole("button", { name: "Guardar borrador" }));
    const { data } = api.save.mock.calls[0][0];
    expect(data).toMatchObject({ version: null, based_on_version: 3 });
  });

  it("un 409 al guardar muestra el mensaje del backend y la acción para reiniciar", async () => {
    api.save.mockRejectedValueOnce(
      new Error(
        '/api/v0/alert-schema/drafts -> 409: {"detail":"El borrador se basa en una versión desactualizada del esquema (v2; la activa es v3). Recárgalo o empieza de nuevo desde la versión activa para continuar."}',
      ),
    );
    const u = userEvent.setup();
    renderEditor();
    await u.click(await screen.findByRole("button", { name: "Editar borrador" }));
    await u.click(screen.getByRole("button", { name: "Guardar borrador" }));
    expect(await screen.findByTestId("schema-action-error")).toHaveTextContent(
      "versión desactualizada del esquema (v2; la activa es v3)",
    );
    expect(
      within(screen.getByTestId("schema-stale-draft")).getByRole("button", {
        name: "Empezar de nuevo desde la activa",
      }),
    ).toBeInTheDocument();
  });

  it("amount y channel son opcionales: sin asignarlos el esquema es válido", async () => {
    const u = userEvent.setup();
    renderEditor();
    await u.click(await screen.findByRole("button", { name: "Editar borrador" }));
    expect(screen.getByTestId("schema-status-band")).toHaveTextContent(
      "Esenciales: 5/5 obligatorios ✓",
    );
    expect(screen.queryByTestId("schema-validation-errors")).toBeNull();
  });
});

describe("idempotencia de campos y mapeos", () => {
  it("rechaza nombres repetidos sin distinguir mayúsculas ni espacios", () => {
    expect(
      fieldIdentityErrors([field("a", { field: "monto" }), field("b", { field: " MONTO " })]),
    ).toEqual([expect.stringMatching(/^Campo duplicado: MONTO/)]);
  });

  it("rechaza el mismo mapeo dos veces pero permite una ubicación con varios destinos", () => {
    expect(
      fieldIdentityErrors([
        field("a", { field: "monto", field_ds_loc: "amount" }),
        field("b", { field: "monto_copia", field_ds_loc: "amount" }),
      ]),
    ).toEqual([]);
    expect(
      fieldIdentityErrors([
        field("a", { field: "monto", field_ds_loc: "amount" }),
        field("b", { field: "Monto", field_ds_loc: " amount " }),
      ]),
    ).toEqual([expect.stringMatching(/^Mapeo duplicado: aric:amount → Monto/)]);
  });

  it("un campo de historial puede repetir el nombre de un campo de la alerta", () => {
    expect(
      fieldIdentityErrors([
        field("a", { field: "amount" }),
        field("h", { field: "amount", is_alert: false, is_history: true, data_source: "host" }),
      ]),
    ).toEqual([]);
  });

  it("rechaza campos leídos del evento sin ubicación; los de ARIA no la necesitan", () => {
    expect(fieldIdentityErrors([field("e", { field: "eventtype", field_ds_loc: " " })])).toEqual([
      expect.stringMatching(/eventtype: falta la ubicación/),
    ]);
    expect(fieldIdentityErrors([field("s", { data_source: "aria", field_ds_loc: "" })])).toEqual(
      [],
    );
  });

  it("el editor bloquea guardar un campo duplicado", async () => {
    const u = userEvent.setup();
    renderEditor();
    await u.click(await screen.findByRole("button", { name: "Editar borrador" }));
    await u.click(screen.getByRole("button", { name: "Campos" }));
    const name = screen.getByRole("textbox", { name: "Campo monto" });
    await u.clear(name);
    await u.type(name, "Event_Type");
    expect(screen.getByTestId("schema-validation-errors")).toHaveTextContent(
      "Campo duplicado: Event_Type",
    );
    expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeDisabled();
  });

  it("el editor bloquea guardar un campo sin ubicación", async () => {
    const u = userEvent.setup();
    renderEditor();
    await u.click(await screen.findByRole("button", { name: "Editar borrador" }));
    await u.click(screen.getByRole("button", { name: "Campos" }));
    await u.click(screen.getByRole("button", { name: "Detalles monto" }));
    await u.clear(
      within(await screen.findByTestId("side-drawer")).getByLabelText("Ubicación monto"),
    );
    expect(screen.getByTestId("schema-validation-errors")).toHaveTextContent(
      "monto: falta la ubicación",
    );
  });

  it("el CSV rechaza duplicados y filas sin ubicación", () => {
    const result = importSchemaCsv(
      "field,field_ds_loc,is_alert,is_history,data_source\n" +
        "amount,amount_value,sí,no,aric\n" +
        "AMOUNT ,amount.baseValue,sí,no,aric\n" +
        "amount,amount,no,sí,host\n" +
        "eventtype,,sí,no,aric\n",
    );
    expect(result.fields.map((item) => [item.id, item.is_history])).toEqual([
      ["field-amount", false],
      ["field-history-amount", true],
    ]);
    expect(result.errors).toEqual([
      expect.stringMatching(/^Fila 3: campo repetido en el archivo: AMOUNT/),
      expect.stringMatching(/^Fila 5: falta la ubicación/),
    ]);
  });
});

describe("Usado por y contrato", () => {
  it("muestra dos consumidores truncados y el resto en +N con la lista completa", async () => {
    const consumers = Array.from({ length: 5 }, (_, index) => ({
      label: `Configuración · nombre muy largo de configuración ${index}`,
      title: `Configuración c${index}`,
    }));
    const u = userEvent.setup();
    render(<UsedByCell consumers={consumers} fieldId="monto" />);
    const cell = screen.getByTestId("usage-monto");
    expect(cell.style.maxWidth).toBe("220px");
    expect(within(cell).getAllByText(/^Configuración ·/)).toHaveLength(2);
    await u.click(screen.getByRole("button", { name: "Ver los 5 consumidores de monto" }));
    const list = await screen.findByTestId("usage-list-monto");
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
  });

  it("el contrato muestra la versión activa y sus campos", () => {
    render(<ActiveSchemaBlock schema={v3} loading={false} failed={false} />);
    expect(screen.getByTestId("contract-active-schema")).toHaveTextContent(
      "Esquema de alerta activo: v3 · 6 campos",
    );
    expect(screen.getByTestId("contract-field-monto")).toHaveTextContent("aric:payload.monto");
    expect(screen.getByTestId("contract-field-event_id")).toHaveTextContent("event_id");
  });

  it("humaniza el 409 con el detalle del backend o un mensaje accionable", () => {
    const stale = new Error("/api/v0/alert-schema/drafts -> 409: {}");
    expect(isStaleSchemaError(stale)).toBe(true);
    expect(humanError(stale)).toMatch(/versión desactualizada.*recárgalo/);
    expect(humanError(new Error('/x -> 409: {"detail":{"code":"x","message":"Mensaje"}}'))).toBe(
      "Mensaje",
    );
  });
});
