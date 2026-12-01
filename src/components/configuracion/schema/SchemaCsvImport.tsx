import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload, X } from "lucide-react";
import type { AlertSchemaField } from "@/lib/api/alertSchema.functions";
import {
  SCHEMA_CSV_COLUMNS,
  buildSchemaCsv,
  buildSchemaTemplateCsv,
  downloadCsv,
  importSchemaCsv,
  mergeImportedFields,
  type SchemaCsvImport as ParsedImport,
  type SchemaMergeMode,
} from "./schemaCsv";

const MAX_BYTES = 2 * 1024 * 1024;

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, "utf-8");
  });
}
const buttonClass =
  "inline-flex items-center gap-1 rounded-md border border-border bg-background px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50";

/**
 * Loads schema fields from a CSV (Excel: "Guardar como CSV UTF-8") into the
 * draft. Parsed in the browser; nothing is saved until the draft is saved.
 */
export function SchemaCsvImport({
  fields,
  fieldRoles,
  version,
  canApply,
  onApply,
}: {
  fields: AlertSchemaField[];
  fieldRoles: Record<string, string>;
  version: number | null;
  /** False when the user cannot edit the schema (e.g. viewing a proposal). */
  canApply: boolean;
  onApply: (next: { fields: AlertSchemaField[]; field_roles: Record<string, string> }) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [mode, setMode] = useState<SchemaMergeMode>("merge");
  const [applied, setApplied] = useState<string | null>(null);

  const reset = () => {
    setFileName("");
    setParsed(null);
    setReadError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const onFile = async (file: File | undefined) => {
    reset();
    setApplied(null);
    if (!file) return;
    setFileName(file.name);
    if (/\.xlsx?$/i.test(file.name)) {
      setReadError(
        'Los archivos de Excel se cargan como CSV: en Excel usa "Guardar como" > "CSV UTF-8 (delimitado por comas)".',
      );
      return;
    }
    if (file.size > MAX_BYTES) {
      setReadError("El archivo supera 2 MB.");
      return;
    }
    try {
      setParsed(importSchemaCsv(await readText(file)));
    } catch {
      setReadError("No se pudo leer el archivo. Verifica que sea un .csv.");
    }
  };

  const merged = parsed
    ? mergeImportedFields({ fields, field_roles: fieldRoles }, parsed, mode)
    : null;
  const removed =
    merged && mode === "replace"
      ? fields.filter((field) => !merged.fields.some((item) => item.id === field.id)).length
      : 0;

  const apply = () => {
    if (!merged) return;
    onApply({ fields: merged.fields, field_roles: merged.field_roles });
    setApplied(
      `Se cargaron ${parsed?.fields.length ?? 0} campos de ${fileName} al borrador. Revisa y guarda el borrador.`,
    );
    reset();
  };

  return (
    <div data-testid="schema-csv-import" className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-xl">
            <p className="text-sm font-semibold">Cargar campos desde CSV / Excel</p>
            <p className="mt-1 text-xs text-text-secondary">
              Descarga la plantilla, llénala (una fila por campo) y cárgala. Desde Excel guarda el
              archivo como <span className="font-medium">CSV UTF-8</span>; se aceptan separadores
              coma o punto y coma. Los campos se cargan al borrador: nada se guarda hasta que
              guardes y propongas el borrador.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonClass}
              onClick={() => downloadCsv(buildSchemaTemplateCsv(), "plantilla-esquema-alerta.csv")}
            >
              <Download className="h-3.5 w-3.5" /> Descargar plantilla
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={fields.length === 0}
              onClick={() =>
                downloadCsv(
                  buildSchemaCsv(fields, fieldRoles),
                  `esquema-alerta${version ? `-v${version}` : ""}.csv`,
                )
              }
            >
              <Download className="h-3.5 w-3.5" /> Exportar campos actuales
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv,.xlsx,.xls"
              className="hidden"
              data-testid="schema-csv-input"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={!canApply}
              title={
                canApply ? undefined : "Solo quien puede editar el esquema puede cargar campos."
              }
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs text-white disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" /> Cargar CSV
            </button>
          </div>
        </div>
      </div>

      {applied && (
        <p
          role="status"
          className="rounded-md border border-success/40 bg-success/10 p-3 text-xs text-text-primary"
        >
          {applied}
        </p>
      )}

      {(readError || parsed) && (
        <div className="space-y-3 rounded-lg border border-border p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold">
              <FileSpreadsheet className="h-4 w-4 text-text-secondary" /> {fileName}
            </p>
            <button type="button" aria-label="Descartar archivo" onClick={reset}>
              <X className="h-4 w-4 text-text-secondary" />
            </button>
          </div>
          {readError && (
            <p
              role="alert"
              className="rounded-md border border-danger/40 bg-danger/10 p-2 text-danger"
            >
              {readError}
            </p>
          )}
          {parsed && merged && (
            <>
              <p>
                {parsed.fields.length} campos válidos · {merged.added} nuevos · {merged.updated}{" "}
                actualizados
                {mode === "replace" && ` · ${removed} se quitan`}
                {Object.keys(parsed.roles).length > 0 &&
                  ` · esenciales: ${Object.keys(parsed.roles).join(", ")}`}
              </p>
              {parsed.ignoredColumns.length > 0 && (
                <p className="text-text-secondary">
                  Columnas ignoradas: {parsed.ignoredColumns.join(", ")}
                </p>
              )}
              {parsed.errors.length > 0 && (
                <div
                  role="alert"
                  data-testid="schema-csv-errors"
                  className="rounded-md border border-danger/40 bg-danger/10 p-2 text-danger"
                >
                  <p className="font-semibold">
                    Filas con errores (no se cargan): {parsed.errors.length}
                  </p>
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
                    {parsed.errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}
              {parsed.fields.length > 0 && (
                <div className="max-h-64 overflow-auto rounded border border-border">
                  <table className="w-full text-left">
                    <thead className="sticky top-0 bg-card">
                      <tr>
                        {["field", "field_name", "data_source", "type", "field_ds_loc"].map(
                          (key) => (
                            <th key={key} className="px-2 py-1 font-medium text-text-secondary">
                              {key}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.fields.map((field) => (
                        <tr key={field.id} className="border-t border-border">
                          <td className="px-2 py-1 font-mono">{field.field}</td>
                          <td className="px-2 py-1">{field.field_name}</td>
                          <td className="px-2 py-1">{field.data_source}</td>
                          <td className="px-2 py-1">{field.type}</td>
                          <td className="px-2 py-1 font-mono">{field.field_ds_loc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="schema-import-mode"
                    checked={mode === "merge"}
                    onChange={() => setMode("merge")}
                  />
                  Combinar (actualiza por nombre y agrega los nuevos)
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="schema-import-mode"
                    checked={mode === "replace"}
                    onChange={() => setMode("replace")}
                  />
                  Reemplazar todos los campos
                </label>
                <button
                  type="button"
                  disabled={!canApply || parsed.fields.length === 0}
                  onClick={apply}
                  className="ml-auto rounded-md bg-primary px-3 py-1.5 text-white disabled:opacity-50"
                >
                  Cargar al borrador
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <details className="rounded-lg border border-border p-4 text-xs">
        <summary className="cursor-pointer font-semibold">Columnas de la plantilla</summary>
        <table className="mt-2 w-full text-left">
          <tbody>
            {SCHEMA_CSV_COLUMNS.map((column) => (
              <tr key={column.key} className="border-t border-border">
                <td className="px-2 py-1 font-mono">{column.key}</td>
                <td className="px-2 py-1">{column.description}</td>
                <td className="px-2 py-1 text-text-secondary">
                  {column.kind === "bool"
                    ? "true / false (sí / no)"
                    : column.values
                      ? column.values.join(", ")
                      : "texto"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
