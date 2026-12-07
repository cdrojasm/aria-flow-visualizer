import type {
  AlertSchemaDataSource,
  AlertSchemaField,
  AlertSchemaFieldType,
} from "@/lib/api/alertSchema.functions";
import { ESSENTIAL_ROLES, fieldMappingKey, fieldNameKey, requiresLocation } from "./schemaHelpers";

/**
 * CSV import/export of the alert schema fields, parsed in the browser (no
 * dependency). Excel users save the sheet as "CSV UTF-8": both "," and ";"
 * (Excel in Spanish locale) are accepted as separators.
 */

const FIELD_TYPES: AlertSchemaFieldType[] = [
  "string",
  "number",
  "bool",
  "date",
  "datetime",
  "list",
];
const DATA_SOURCES: AlertSchemaDataSource[] = ["aric", "host", "aria"];
const SENSITIVITY_STRATEGIES = ["anonymize", "obfuscate"];

type ColumnKind = "text" | "bool" | "enum";
export type SchemaCsvColumn = {
  key: keyof AlertSchemaField | "essential_role";
  kind: ColumnKind;
  description: string;
  values?: readonly string[];
};

/** Template columns, in order. Header = the API attribute name. */
export const SCHEMA_CSV_COLUMNS: SchemaCsvColumn[] = [
  { key: "field", kind: "text", description: "Nombre técnico del campo (obligatorio)." },
  { key: "field_name", kind: "text", description: "Nombre visible." },
  { key: "field_ds_loc", kind: "text", description: "Ubicación en el origen (ruta)." },
  { key: "data_source", kind: "enum", values: DATA_SOURCES, description: "Origen." },
  { key: "type", kind: "enum", values: FIELD_TYPES, description: "Tipo de dato." },
  { key: "is_alert", kind: "bool", description: "Dato de la alerta." },
  { key: "is_mandatory", kind: "bool", description: "Obligatorio." },
  { key: "is_history", kind: "bool", description: "Historial." },
  { key: "is_core", kind: "bool", description: "Core." },
  { key: "is_label", kind: "bool", description: "Desenlace (etiqueta)." },
  { key: "is_sensible", kind: "bool", description: "Sensible." },
  {
    key: "sensitivity_strategy",
    kind: "enum",
    values: SENSITIVITY_STRATEGIES,
    description: "Estrategia sensible (si es sensible).",
  },
  { key: "is_identifier", kind: "bool", description: "Es un identificador." },
  { key: "available_at_decision", kind: "bool", description: "Disponible al decidir." },
  { key: "group", kind: "text", description: "Grupo." },
  { key: "description", kind: "text", description: "Descripción." },
  { key: "use_locale", kind: "bool", description: "Usa locale." },
  { key: "locale_type", kind: "text", description: "Tipo de locale (si usa locale)." },
  {
    key: "essential_role",
    kind: "enum",
    values: ESSENTIAL_ROLES.map((role) => role.name),
    description: "Campo esencial que cubre (opcional).",
  },
  { key: "id", kind: "text", description: "Id interno; vacío = se genera." },
];

const BOOL_DEFAULTS: Partial<Record<keyof AlertSchemaField, boolean>> = {
  is_alert: true,
  available_at_decision: true,
};
const TRUE_VALUES = new Set(["true", "1", "si", "sí", "s", "yes", "y", "x", "verdadero"]);
const FALSE_VALUES = new Set(["false", "0", "no", "n", "falso"]);

/* ───────────── writing ───────────── */

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toRow(
  field: AlertSchemaField,
  roles: Record<string, string>,
  includeIds: boolean,
): string[] {
  const role = Object.entries(roles).find(([, id]) => id === field.id)?.[0] ?? "";
  return SCHEMA_CSV_COLUMNS.map(({ key }) => {
    if (key === "essential_role") return role;
    if (key === "id" && !includeIds) return "";
    const value = field[key];
    if (typeof value === "boolean") return value ? "true" : "false";
    if (key === "available_at_decision" && value === undefined) return "true";
    if (key === "is_identifier" && value === undefined) return "false";
    return value === null || value === undefined ? "" : String(value);
  });
}

/** CSV text (with BOM so Excel opens it as UTF-8). */
export function buildSchemaCsv(
  fields: AlertSchemaField[],
  roles: Record<string, string> = {},
  { includeIds = true }: { includeIds?: boolean } = {},
): string {
  const lines = [
    SCHEMA_CSV_COLUMNS.map((column) => column.key),
    ...fields.map((field) => toRow(field, roles, includeIds)),
  ];
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const EXAMPLE_FIELD = (patch: Partial<AlertSchemaField>): AlertSchemaField => ({
  id: "",
  data_source: "aric",
  field: "",
  field_name: "",
  field_ds_loc: "",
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
  ...patch,
});

/** Template: header plus example rows that show every role and the essential columns. */
export function buildSchemaTemplateCsv(): string {
  const examples = [
    EXAMPLE_FIELD({
      id: "ex-event-id",
      field: "event_id",
      field_name: "Id del evento",
      field_ds_loc: "event.id",
      is_mandatory: true,
      is_core: true,
      is_identifier: true,
      group: "evento",
      description: "Identificador único del evento.",
    }),
    EXAMPLE_FIELD({
      id: "ex-amount",
      field: "amount",
      field_name: "Monto",
      field_ds_loc: "transaction.amount",
      type: "number",
      is_mandatory: true,
      is_core: true,
      group: "transaccion",
      description: "Monto de la transacción.",
      use_locale: true,
      locale_type: "currency",
    }),
    EXAMPLE_FIELD({
      id: "ex-document",
      field: "document_number",
      field_name: "Documento",
      field_ds_loc: "customer.document",
      data_source: "host",
      is_alert: false,
      is_history: true,
      is_sensible: true,
      sensitivity_strategy: "anonymize",
      group: "cliente",
      description: "Documento del cliente (sensible).",
    }),
    EXAMPLE_FIELD({
      id: "ex-label",
      field: "marcacion_final",
      field_name: "Marcación final",
      field_ds_loc: "case.final_label",
      is_alert: false,
      is_label: true,
      available_at_decision: false,
      group: "desenlace",
      description: "Desenlace confirmado por el analista.",
    }),
  ];
  return buildSchemaCsv(
    examples,
    { event_id: "ex-event-id", amount: "ex-amount" },
    { includeIds: false },
  );
}

export function downloadCsv(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/* ───────────── reading ───────────── */

/** RFC 4180 rows; separator is "," or ";" (whichever the header uses most). */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const separator =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ""));
}

export type SchemaCsvImport = {
  fields: AlertSchemaField[];
  roles: Record<string, string>;
  errors: string[];
  /** Header columns not recognized (ignored). */
  ignoredColumns: string[];
};

const normalize = (value: string) => value.trim().toLowerCase();

function slug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Turns the CSV into schema fields. Row errors are collected (row numbers
 * match the spreadsheet: header = row 1); rows with errors are skipped.
 */
export function importSchemaCsv(text: string): SchemaCsvImport {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length === 0)
    return { fields: [], roles: {}, errors: ["El archivo está vacío."], ignoredColumns: [] };
  const header = rows[0].map(normalize);
  const known = new Set<string>(SCHEMA_CSV_COLUMNS.map((column) => column.key));
  const ignoredColumns = rows[0].filter((_, index) => header[index] && !known.has(header[index]));
  if (!header.includes("field")) {
    return {
      fields: [],
      roles: {},
      errors: ['Falta la columna "field". Usa la plantilla para ver los encabezados esperados.'],
      ignoredColumns,
    };
  }
  const fields: AlertSchemaField[] = [];
  const roles: Record<string, string> = {};
  // Same identity rules as the backend: names trimmed and case-insensitive
  // (history fields apart), one mapping per location → field.
  const seenFields = new Map<string, string>();
  const seenMappings = new Set<string>();
  const seenIds = new Set<string>();
  rows.slice(1).forEach((cells, offset) => {
    const line = offset + 2;
    const raw = (key: string) => {
      const index = header.indexOf(key);
      return index >= 0 ? (cells[index] ?? "").trim() : "";
    };
    const rowErrors: string[] = [];
    const name = raw("field");
    if (!name) rowErrors.push("falta el nombre del campo (field)");
    const field = EXAMPLE_FIELD({ field: name });
    for (const column of SCHEMA_CSV_COLUMNS) {
      if (column.key === "field" || column.key === "essential_role") continue;
      const value = raw(column.key);
      const key = column.key as keyof AlertSchemaField;
      if (column.kind === "bool") {
        if (!value) {
          (field as Record<string, unknown>)[key] = BOOL_DEFAULTS[key] ?? false;
        } else if (TRUE_VALUES.has(normalize(value)))
          (field as Record<string, unknown>)[key] = true;
        else if (FALSE_VALUES.has(normalize(value)))
          (field as Record<string, unknown>)[key] = false;
        else rowErrors.push(`${column.key}: "${value}" no es sí/no`);
      } else if (column.kind === "enum") {
        if (!value) continue;
        const option = column.values?.find((item) => item === normalize(value));
        if (option) (field as Record<string, unknown>)[key] = option;
        else
          rowErrors.push(`${column.key}: "${value}" no es válido (${column.values?.join(", ")})`);
      } else if (value) {
        (field as Record<string, unknown>)[key] = value;
      }
    }
    if (name) {
      if (field.field_ds_loc && seenMappings.has(fieldMappingKey(field)))
        rowErrors.push(
          `mapeo repetido en el archivo: ${field.data_source}:${field.field_ds_loc} → ${name}`,
        );
      else if (seenFields.has(fieldNameKey(field)))
        rowErrors.push(
          `campo repetido en el archivo: ${name} (ya está como ${seenFields.get(fieldNameKey(field))})`,
        );
    }
    if (requiresLocation(field) && !field.field_ds_loc)
      rowErrors.push("falta la ubicación en el origen (field_ds_loc)");
    let id = raw("id") || `field-${field.is_history ? "history-" : ""}${slug(name) || line}`;
    for (let suffix = 2; !raw("id") && seenIds.has(id); suffix++)
      id = `field-${slug(name)}-${suffix}`;
    field.id = id;
    const role = raw("essential_role");
    if (role) {
      const essential = ESSENTIAL_ROLES.find((item) => item.name === normalize(role));
      if (!essential) rowErrors.push(`essential_role: "${role}" no es un campo esencial`);
      else if (roles[essential.name])
        rowErrors.push(`essential_role: ${essential.name} ya está asignado a otra fila`);
      else roles[essential.name] = field.id;
    }
    if (rowErrors.length) {
      errors.push(`Fila ${line}: ${rowErrors.join("; ")}.`);
      Object.keys(roles).forEach((key) => roles[key] === field.id && delete roles[key]);
      return;
    }
    seenFields.set(fieldNameKey(field), name);
    seenMappings.add(fieldMappingKey(field));
    seenIds.add(field.id);
    fields.push(field);
  });
  if (rows.length === 1) errors.push("El archivo solo tiene encabezados, sin campos.");
  return { fields, roles, errors, ignoredColumns };
}

export type SchemaMergeMode = "merge" | "replace";

/**
 * Applies the imported fields to the current ones. "merge" updates fields
 * with the same name (keeping their id) and appends the new ones;
 * "replace" swaps the whole list. Roles from the file override the current
 * assignment for those roles only.
 */
export function mergeImportedFields(
  current: { fields: AlertSchemaField[]; field_roles: Record<string, string> },
  imported: Pick<SchemaCsvImport, "fields" | "roles">,
  mode: SchemaMergeMode,
): {
  fields: AlertSchemaField[];
  field_roles: Record<string, string>;
  added: number;
  updated: number;
} {
  const byName = new Map(current.fields.map((field) => [fieldNameKey(field), field]));
  const idMap = new Map<string, string>();
  let added = 0;
  let updated = 0;
  const incoming = imported.fields.map((field) => {
    const existing = byName.get(fieldNameKey(field));
    if (existing) {
      updated++;
      idMap.set(field.id, existing.id);
      return { ...field, id: existing.id };
    }
    added++;
    return field;
  });
  const fields =
    mode === "replace"
      ? incoming
      : [
          ...current.fields.map((field) => incoming.find((item) => item.id === field.id) ?? field),
          ...incoming.filter((field) => !byName.has(fieldNameKey(field))),
        ];
  const keptIds = new Set(fields.map((field) => field.id));
  const baseRoles =
    mode === "replace"
      ? Object.fromEntries(Object.entries(current.field_roles).filter(([, id]) => keptIds.has(id)))
      : { ...current.field_roles };
  const field_roles = { ...baseRoles };
  Object.entries(imported.roles).forEach(([role, id]) => {
    field_roles[role] = idMap.get(id) ?? id;
  });
  return { fields, field_roles, added, updated };
}
