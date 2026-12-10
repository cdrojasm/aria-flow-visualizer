import { useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import type {
  AlertSchemaField,
  AlertSchemaFieldType,
  AlertSchemaUsage,
} from "@/lib/api/alertSchema.functions";
import {
  FIELD_ROLE_LABELS,
  deriveFieldRole,
  flagsForRole,
  type FieldRole,
} from "@/lib/alertSchemaRoles";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fieldConsumers, type FieldConsumer } from "./schemaHelpers";

export const FIELD_TYPES: AlertSchemaFieldType[] = [
  "string",
  "number",
  "bool",
  "date",
  "datetime",
  "list",
];
export const ROLE_ORDER: FieldRole[] = ["alert", "history", "label", "agent_result"];

/** Patch to apply when the user picks a single role for a field. */
export function patchForRole(field: AlertSchemaField, role: FieldRole): Partial<AlertSchemaField> {
  const flags = flagsForRole(role);
  const patch: Partial<AlertSchemaField> = {
    is_alert: flags.is_alert,
    is_history: flags.is_history,
    is_label: flags.is_label,
  };
  if (role === "agent_result") {
    patch.data_source = "aria";
    patch.is_mandatory = false;
  } else if (field.data_source === "aria") {
    patch.data_source = "aric";
  }
  return patch;
}

const inputClass = "w-full rounded border border-border bg-background px-2 py-1 text-xs";
const chipClass =
  "rounded-full border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium";

/** "Usado por" never grows past this width: chips truncate and the rest go to "+N". */
export const USED_BY_MAX_WIDTH = 220;
const USED_BY_VISIBLE = 2;

export function UsedByCell({
  consumers,
  fieldId,
}: {
  consumers: FieldConsumer[];
  fieldId: string;
}) {
  if (!consumers.length) return <span className="text-text-secondary">—</span>;
  const hidden = consumers.length - USED_BY_VISIBLE;
  return (
    <span
      data-testid={`usage-${fieldId}`}
      className="flex min-w-0 flex-wrap items-center gap-1"
      style={{ maxWidth: USED_BY_MAX_WIDTH }}
    >
      {consumers.slice(0, USED_BY_VISIBLE).map((consumer) => (
        <span
          key={consumer.label}
          title={consumer.title}
          className={`${chipClass} block max-w-[150px] truncate`}
        >
          {consumer.label}
        </span>
      ))}
      {hidden > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Ver los ${consumers.length} consumidores de ${fieldId}`}
              title={consumers.map((consumer) => consumer.title).join("\n")}
              className={`${chipClass} shrink-0`}
            >
              +{hidden}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="max-h-64 w-80 overflow-auto p-3 text-xs"
            data-testid={`usage-list-${fieldId}`}
          >
            <p className="mb-2 font-semibold">Usado por ({consumers.length})</p>
            <ul className="space-y-1">
              {consumers.map((consumer) => (
                <li key={consumer.label} title={consumer.title} className="break-words">
                  {consumer.label}
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}

export function RoleSelect({
  field,
  disabled,
  onChange,
}: {
  field: AlertSchemaField;
  disabled: boolean;
  onChange: (id: string, patch: Partial<AlertSchemaField>) => void;
}) {
  return (
    <select
      aria-label={`Rol ${field.id}`}
      value={deriveFieldRole(field)}
      disabled={disabled}
      onChange={(e) => onChange(field.id, patchForRole(field, e.target.value as FieldRole))}
      className="rounded border border-border bg-background px-2 py-1 text-xs"
    >
      {ROLE_ORDER.map((role) => (
        <option key={role} value={role}>
          {FIELD_ROLE_LABELS[role]}
        </option>
      ))}
    </select>
  );
}

export function fieldColumns(
  readOnly: boolean,
  impact: Record<string, unknown>[],
  onChange: (id: string, patch: Partial<AlertSchemaField>) => void,
  onOpen: (id: string) => void,
  showUsedBy = true,
  usage: AlertSchemaUsage | null = null,
): DataTableColumn<AlertSchemaField>[] {
  const columns: DataTableColumn<AlertSchemaField>[] = [
    {
      key: "field",
      label: "Campo",
      minWidth: 140,
      sortValue: (f) => f.field,
      searchValue: (f) => `${f.field} ${f.field_ds_loc}`,
      render: (f) =>
        readOnly ? (
          <span data-testid={`field-text-${f.id}`} className="text-xs">
            {f.field || "—"}
          </span>
        ) : (
          <input
            aria-label={`Campo ${f.id}`}
            value={f.field}
            onChange={(e) => onChange(f.id, { field: e.target.value })}
            className={inputClass}
          />
        ),
    },
    {
      key: "field_name",
      label: "Nombre visible",
      minWidth: 160,
      sortValue: (f) => f.field_name,
      searchValue: (f) => f.field_name,
      render: (f) =>
        readOnly ? (
          <span className="text-xs">{f.field_name || "—"}</span>
        ) : (
          <input
            aria-label={`Nombre ${f.id}`}
            value={f.field_name}
            onChange={(e) => onChange(f.id, { field_name: e.target.value })}
            className={inputClass}
          />
        ),
    },
    {
      key: "type",
      label: "Tipo",
      minWidth: 100,
      sortValue: (f) => f.type,
      searchValue: (f) => f.type,
      render: (f) =>
        readOnly ? (
          <span className="text-xs">{f.type}</span>
        ) : (
          <select
            aria-label={`Tipo ${f.id}`}
            value={f.type}
            onChange={(e) => onChange(f.id, { type: e.target.value as AlertSchemaFieldType })}
            className="rounded border border-border bg-background px-2 py-1 text-xs"
          >
            {FIELD_TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        ),
    },
    {
      key: "role",
      label: "Rol",
      minWidth: 150,
      sortValue: (f) => deriveFieldRole(f),
      searchValue: (f) => FIELD_ROLE_LABELS[deriveFieldRole(f)],
      render: (f) =>
        readOnly ? (
          <span className="text-xs">{FIELD_ROLE_LABELS[deriveFieldRole(f)]}</span>
        ) : (
          <RoleSelect field={f} disabled={false} onChange={onChange} />
        ),
    },
    ...(showUsedBy
      ? [
          {
            key: "used_by",
            label: "Usado por",
            minWidth: 120,
            render: (f) => (
              <UsedByCell consumers={fieldConsumers(f, usage, impact)} fieldId={f.id} />
            ),
          } satisfies DataTableColumn<AlertSchemaField>,
        ]
      : []),
    {
      key: "chips",
      label: "Marcas",
      minWidth: 170,
      render: (f) => (
        <span data-testid={`chips-${f.id}`} className="flex flex-wrap gap-1">
          {f.is_core && <span className={chipClass}>Core</span>}
          {f.is_sensible && (
            <span
              className={`${chipClass} ${f.sensitivity_strategy ? "" : "border-danger/50 text-danger"}`}
            >
              {f.sensitivity_strategy ? "Sensible" : "Sensible sin estrategia"}
            </span>
          )}
          {f.is_mandatory && <span className={chipClass}>Obligatorio</span>}
          {f.is_identifier === true && <span className={chipClass}>Identificador</span>}
          {f.available_at_decision === false && (
            <span className={chipClass}>Posterior a la decisión</span>
          )}
        </span>
      ),
    },
    {
      key: "details",
      label: "Detalles",
      minWidth: 90,
      render: (f) => (
        <button
          type="button"
          aria-label={`Detalles ${f.id}`}
          onClick={() => onOpen(f.id)}
          className="rounded-md border border-border px-2 py-1 text-xs"
        >
          Detalles
        </button>
      ),
    },
  ];
  return columns;
}

export function FieldsByRole({
  fields,
  readOnly,
  impact,
  usage = null,
  onChange,
  onOpen,
}: {
  fields: AlertSchemaField[];
  readOnly: boolean;
  impact: Record<string, unknown>[];
  usage?: AlertSchemaUsage | null;
  onChange: (id: string, patch: Partial<AlertSchemaField>) => void;
  onOpen: (id: string) => void;
}) {
  // "Usado por" only earns a column once some field actually has consumers.
  const showUsedBy = fields.some((field) => fieldConsumers(field, usage, impact).length > 0);
  const [selectedRole, setSelectedRole] = useState<FieldRole>("alert");
  // A field that changes role moves to another group: follow it there.
  const changeAndFollow = (id: string, patch: Partial<AlertSchemaField>) => {
    const field = fields.find((item) => item.id === id);
    if (field) setSelectedRole(deriveFieldRole({ ...field, ...patch }));
    onChange(id, patch);
  };
  const columns = fieldColumns(readOnly, impact, changeAndFollow, onOpen, showUsedBy, usage);
  const grouped = ROLE_ORDER.map((role) => ({
    role,
    rows: fields.filter((field) => deriveFieldRole(field) === role),
  })).filter((group) => group.rows.length > 0);
  const activeRole = grouped.some((group) => group.role === selectedRole)
    ? selectedRole
    : grouped[0]?.role;
  return (
    <>
      <div role="tablist" aria-label="Grupo de campos" className="flex flex-wrap gap-1">
        {grouped.map(({ role, rows }) => (
          <button
            key={role}
            type="button"
            role="tab"
            aria-selected={role === activeRole}
            onClick={() => setSelectedRole(role)}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
              role === activeRole
                ? "bg-primary text-white"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {FIELD_ROLE_LABELS[role]} ({rows.length})
          </button>
        ))}
      </div>
      {grouped.map(({ role, rows }) => (
        <div
          key={role}
          data-testid={`fields-role-${role}`}
          hidden={role !== activeRole}
          className="space-y-2"
        >
          <DataTable
            storageKey="alert-schema-fields-v2"
            title={FIELD_ROLE_LABELS[role]}
            columns={columns}
            rows={rows
              .slice()
              .sort(
                (left, right) =>
                  left.field.localeCompare(right.field) ||
                  left.field_ds_loc.localeCompare(right.field_ds_loc),
              )}
            rowKey={(field) => field.id}
            pageSize={50}
            // About fifteen rows; the rest scrolls inside the table.
            maxBodyHeight={660}
            itemLabel="campos"
            searchLabel={`Buscar campos en ${FIELD_ROLE_LABELS[role]}`}
            searchPlaceholder="Buscar campo, ubicación o tipo…"
          />
        </div>
      ))}
    </>
  );
}
