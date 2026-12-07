import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AlertSchemaEditor } from "@/components/configuracion/schema/AlertSchemaEditor";
import {
  buildSchemaCsv,
  buildSchemaTemplateCsv,
  importSchemaCsv,
  mergeImportedFields,
  parseCsv,
} from "@/components/configuracion/schema/schemaCsv";
import type { AlertSchemaField } from "@/lib/api/alertSchema.functions";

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
  is_identifier: false,
  available_at_decision: true,
  ...over,
});

describe("schema CSV parsing", () => {
  it("reads quoted cells, BOM and Excel's semicolon separator", () => {
    expect(parseCsv('\uFEFFfield;description\r\nmonto;"con ; y ""comillas"""\r\n')).toEqual([
      ["field", "description"],
      ["monto", 'con ; y "comillas"'],
    ]);
  });

  it("round-trips the template and export", () => {
    const template = importSchemaCsv(buildSchemaTemplateCsv());
    expect(template.errors).toEqual([]);
    expect(template.fields.map((item) => item.field)).toEqual([
      "event_id",
      "amount",
      "document_number",
      "marcacion_final",
    ]);
    expect(template.roles).toEqual({ event_id: "field-event_id", amount: "field-amount" });

    const fields = [
      field("monto", { type: "number", is_sensible: true, sensitivity_strategy: "obfuscate" }),
    ];
    const exported = importSchemaCsv(buildSchemaCsv(fields, { amount: "monto" }));
    expect(exported.fields).toEqual(fields);
    expect(exported.roles).toEqual({ amount: "monto" });
  });

  it("reports invalid rows with their spreadsheet line and skips them", () => {
    const result = importSchemaCsv(
      "field,field_ds_loc,type,is_core,essential_role,extra\nok,ok,number,sí,amount,x\nmalo,malo,decimal,quizas,,\n,x,string,,,\n",
    );
    expect(result.fields.map((item) => item.field)).toEqual(["ok"]);
    expect(result.fields[0]).toMatchObject({ type: "number", is_core: true, is_alert: true });
    expect(result.ignoredColumns).toEqual(["extra"]);
    expect(result.errors).toEqual([
      expect.stringMatching(
        /^Fila 3: type: "decimal" no es válido.*is_core: "quizas" no es sí\/no\.$/,
      ),
      "Fila 4: falta el nombre del campo (field).",
    ]);
  });

  it("requires the field column", () => {
    expect(importSchemaCsv("nombre\nx\n").errors[0]).toMatch(/Falta la columna "field"/);
  });

  it("merges by field name keeping ids, or replaces the list", () => {
    const current = {
      fields: [field("a-id", { field: "a" }), field("b")],
      field_roles: { event_id: "a-id", channel: "b" },
    };
    const imported = importSchemaCsv(
      "field,field_name,field_ds_loc,essential_role\na,Nuevo A,payload.a,\nc,C,payload.c,customer_id\n",
    );
    const merged = mergeImportedFields(current, imported, "merge");
    expect(merged.fields.map((item) => [item.id, item.field_name])).toEqual([
      ["a-id", "Nuevo A"],
      ["b", "b"],
      ["field-c", "C"],
    ]);
    expect(merged).toMatchObject({ added: 1, updated: 1 });
    expect(merged.field_roles).toEqual({ event_id: "a-id", channel: "b", customer_id: "field-c" });

    const replaced = mergeImportedFields(current, imported, "replace");
    expect(replaced.fields.map((item) => item.id)).toEqual(["a-id", "field-c"]);
    expect(replaced.field_roles).toEqual({ event_id: "a-id", customer_id: "field-c" });
  });
});

const active = {
  version: 3,
  status: "active",
  fields: [field("event_id")],
  field_roles: { event_id: "event_id" },
  proposed_by: null,
  proposed_at: null,
  approved_by: null,
  approved_at: null,
  impact_acknowledged: false,
  based_on_version: null,
  comparison: {},
  impact: [],
};
vi.mock("@/hooks/useRole", () => ({ useRole: () => ({ user: { id: "me" }, role: "manager" }) }));
vi.mock("@/lib/api/alertSchema.functions", () => ({
  getActiveAlertSchema: () => Promise.resolve(active),
  listAlertSchemaVersions: () => Promise.resolve([active]),
  getAlertSchemaUsage: () => Promise.reject(new Error("sin endpoint")),
  listAlertSchemaSuggestions: () => Promise.resolve([]),
  getAlertSchemaPresence: () => Promise.resolve(null),
  saveAlertSchemaDraft: vi.fn(),
  proposeAlertSchema: vi.fn(),
  approveAlertSchema: vi.fn(),
  rejectAlertSchema: vi.fn(),
}));

describe("schema CSV import tab", () => {
  it("loads the CSV fields into a new draft", async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <AlertSchemaEditor />
      </QueryClientProvider>,
    );
    const userE = userEvent.setup();
    await screen.findByText(/Vista: v3/);
    await userE.click(screen.getByRole("button", { name: "Importar CSV" }));
    const csv = new File(["field,field_ds_loc,type\nmonto,payload.monto,number\n"], "campos.csv", {
      type: "text/csv",
    });
    await userE.upload(screen.getByTestId("schema-csv-input"), csv);
    expect(
      await screen.findByText(/1 campos válidos · 1 nuevos · 0 actualizados/),
    ).toBeInTheDocument();
    await userE.click(screen.getByRole("button", { name: "Cargar al borrador" }));
    expect(screen.getByRole("status")).toHaveTextContent("Se cargaron 1 campos de campos.csv");
    await userE.click(screen.getByRole("button", { name: "Campos" }));
    expect(screen.getAllByDisplayValue("monto").length).toBeGreaterThan(0);
  });

  it("asks to save Excel files as CSV", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AlertSchemaEditor />
      </QueryClientProvider>,
    );
    const userE = userEvent.setup();
    await screen.findByText(/Vista: v3/);
    await userE.click(screen.getByRole("button", { name: "Importar CSV" }));
    await userE.upload(
      screen.getByTestId("schema-csv-input"),
      new File(["x"], "campos.xlsx", { type: "application/vnd.ms-excel" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("CSV UTF-8");
  });
});
