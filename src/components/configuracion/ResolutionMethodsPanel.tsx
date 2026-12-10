import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { SideDrawer } from "@/components/ui/side-drawer";
import { RESOLUTION_TAG_LABELS, type ResolutionTag } from "@/data/configs";
import { fieldErrorFor } from "@/lib/api/fieldErrors";
import {
  createResolutionMethod,
  deleteResolutionMethod,
  listResolutionMethods,
  updateResolutionMethod,
  type ResolutionMethodResponse,
  type ResolutionParameter,
} from "@/lib/api/resolutionMethod.functions";

const TAGS = Object.keys(RESOLUTION_TAG_LABELS) as ResolutionTag[];
const PARAMETER_TYPES: { value: ResolutionParameter["type"]; label: string }[] = [
  { value: "string", label: "Texto" },
  { value: "number", label: "Número" },
  { value: "boolean", label: "Sí / No" },
  { value: "object", label: "Objeto JSON" },
  { value: "array", label: "Lista" },
];
const selectClass =
  "h-9 rounded-md border border-border bg-background px-2 text-[13px] focus:border-primary focus:outline-none";

type Form = {
  id: string | null;
  value: string;
  tag: ResolutionTag;
  description: string;
  parameters: ResolutionParameter[];
};

const EMPTY: Form = {
  id: null,
  value: "",
  tag: "scale_to_analyst",
  description: "",
  parameters: [],
};

/* ─── "Métodos de resolución" ────────────────────────────
   The single place where resolution methods are defined. Deterministic
   decisions, modus operandi playbooks and the queue discard behaviour only
   pick from this catalog. */
export function ResolutionMethodsPanel({ readOnly }: { readOnly?: boolean }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["resolutionMethods", "all"],
    queryFn: () => listResolutionMethods({ data: { activeOnly: false } }),
  });
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ResolutionMethodResponse | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["resolutionMethods"] });
  const open = (next: Form) => {
    setNameError(undefined);
    setError(null);
    setForm(next);
  };
  const patchParameter = (index: number, patch: Partial<ResolutionParameter>) =>
    setForm(
      (f) =>
        f && {
          ...f,
          parameters: f.parameters.map((p, i) => (i === index ? { ...p, ...patch } : p)),
        },
    );

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setError(null);
    const body = {
      value: form.value.trim(),
      resolutionTag: form.tag,
      description: form.description,
      parameters: form.parameters,
    };
    try {
      if (form.id) await updateResolutionMethod({ data: { entryId: form.id, ...body } });
      else await createResolutionMethod({ data: body });
      setForm(null);
      await refresh();
    } catch (err) {
      const duplicate = fieldErrorFor(err, "value");
      if (duplicate) setNameError(duplicate);
      else setError(err instanceof Error ? err.message : "No se pudo guardar el método.");
    } finally {
      setSaving(false);
    }
  };

  const run = async (action: () => Promise<unknown>, failure: string) => {
    setError(null);
    try {
      await action();
      await refresh();
    } catch {
      setError(failure);
    }
  };

  const columns: DataTableColumn<ResolutionMethodResponse>[] = [
    {
      key: "value",
      label: "Método",
      render: (m) => (
        <div className="max-w-sm">
          <p className={m.active ? "font-medium" : "text-text-secondary line-through"}>{m.value}</p>
          {m.description && (
            <p className="line-clamp-2 text-[12px] text-text-secondary" title={m.description}>
              {m.description}
            </p>
          )}
        </div>
      ),
      sortValue: (m) => m.value,
      searchValue: (m) => `${m.value} ${m.description}`,
    },
    {
      key: "tag",
      label: "Vía",
      render: (m) => RESOLUTION_TAG_LABELS[m.resolution_tag],
      sortValue: (m) => m.resolution_tag,
      searchValue: (m) => RESOLUTION_TAG_LABELS[m.resolution_tag],
    },
    {
      key: "parameters",
      label: "Campos JSON",
      render: (m) => (
        <span
          className="block max-w-[220px] truncate font-mono text-[12px]"
          title={m.parameters.map((p) => p.name).join(", ")}
        >
          {m.parameters.map((p) => p.name).join(", ") || "—"}
        </span>
      ),
      searchValue: (m) => m.parameters.map((p) => p.name).join(" "),
    },
    {
      key: "active",
      label: "Estado",
      render: (m) => (
        <button
          type="button"
          disabled={readOnly}
          onClick={() =>
            run(
              () => updateResolutionMethod({ data: { entryId: m.id, active: !m.active } }),
              "No se pudo actualizar el método.",
            )
          }
          className="text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
        >
          {m.active ? "Desactivar" : "Activar"}
        </button>
      ),
      sortValue: (m) => Number(m.active),
      searchValue: (m) => (m.active ? "Activo" : "Inactivo"),
    },
  ];

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-text-primary">Métodos de resolución</h2>
          <p className="mt-0.5 max-w-2xl text-[12px] text-text-secondary">
            Se definen una sola vez aquí y se eligen en las decisiones determinísticas, los
            playbooks de modus operandi y el descarte de cola. La descripción se muestra donde se
            elige el método y la recibe el agente analista. Los cambios se aplican de inmediato.
          </p>
        </div>
        <Button type="button" size="sm" disabled={readOnly} onClick={() => open(EMPTY)}>
          <Plus className="h-4 w-4" /> Nuevo método
        </Button>
      </div>
      <DataTable<ResolutionMethodResponse>
        storageKey="configuration.resolution-methods"
        columns={columns}
        rows={query.data ?? []}
        rowKey={(m) => m.id}
        isLoading={query.isLoading}
        error={query.isError ? "No se pudo cargar el catálogo." : (error ?? undefined)}
        actions={(m) => (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={readOnly}
              aria-label={`Editar método ${m.value}`}
              onClick={() =>
                open({
                  id: m.id,
                  value: m.value,
                  tag: m.resolution_tag,
                  description: m.description,
                  parameters: m.parameters,
                })
              }
              className="rounded p-1 text-text-secondary hover:bg-surface hover:text-primary disabled:opacity-50"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={readOnly}
              aria-label={`Eliminar método ${m.value}`}
              onClick={() => setDeleting(m)}
              className="rounded p-1 text-text-secondary hover:bg-danger/10 hover:text-danger disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        emptyLabel="Sin métodos de resolución."
        pageSize={10}
        itemLabel="método"
      />

      <SideDrawer
        open={!!form}
        onOpenChange={(next) => !next && setForm(null)}
        size="md"
        title={form?.id ? "Editar método de resolución" : "Nuevo método de resolución"}
        description="Cada método mapea a una de las vías que ARIA sabe ejecutar."
      >
        {form && (
          <div className="space-y-4">
            <label className="block text-[12px] font-medium">
              Nombre
              <Input
                value={form.value}
                maxLength={200}
                onChange={(e) => {
                  setForm({ ...form, value: e.target.value });
                  setNameError(undefined);
                }}
                className="mt-1"
              />
            </label>
            <FieldError message={nameError} />
            <label className="block text-[12px] font-medium">
              Vía
              <select
                value={form.tag}
                onChange={(e) => setForm({ ...form, tag: e.target.value as ResolutionTag })}
                className={`${selectClass} mt-1 w-full`}
              >
                {TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {RESOLUTION_TAG_LABELS[tag]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px] font-medium">
              Descripción
              <textarea
                value={form.description}
                maxLength={1000}
                rows={3}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Cuándo usarlo y qué hace."
                className="mt-1 w-full rounded-md border border-border px-3 py-2 text-[13px] font-normal focus:border-primary focus:outline-none"
              />
            </label>
            <div className="space-y-2">
              <p className="text-[12px] font-medium">Parámetros (campos JSON)</p>
              {form.parameters.map((parameter, index) => (
                <div key={index} className="space-y-2 rounded-md border border-border p-2">
                  <div className="flex items-center gap-2">
                    <Input
                      aria-label={`Nombre del campo ${index + 1}`}
                      placeholder="nombre_del_campo"
                      value={parameter.name}
                      onChange={(e) => patchParameter(index, { name: e.target.value })}
                      className="font-mono"
                    />
                    <select
                      aria-label={`Tipo del campo ${index + 1}`}
                      value={parameter.type}
                      onChange={(e) =>
                        patchParameter(index, {
                          type: e.target.value as ResolutionParameter["type"],
                        })
                      }
                      className={selectClass}
                    >
                      {PARAMETER_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Quitar campo ${index + 1}`}
                      onClick={() =>
                        setForm({
                          ...form,
                          parameters: form.parameters.filter((_, i) => i !== index),
                        })
                      }
                      className="rounded p-1 text-text-secondary hover:text-danger"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <Input
                    aria-label={`Descripción del campo ${index + 1}`}
                    placeholder="Qué debe contener"
                    value={parameter.description}
                    onChange={(e) => patchParameter(index, { description: e.target.value })}
                  />
                  <label className="flex items-center gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      checked={parameter.required}
                      onChange={(e) => patchParameter(index, { required: e.target.checked })}
                    />
                    Obligatorio
                  </label>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    parameters: [
                      ...form.parameters,
                      { name: "", type: "string", description: "", required: false },
                    ],
                  })
                }
                className="text-[12px] font-medium text-primary hover:underline"
              >
                + Agregar campo
              </button>
            </div>
            {error && (
              <p role="alert" className="text-[12px] text-danger">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setForm(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving || !form.value.trim() || form.parameters.some((p) => !p.name)}
                onClick={save}
              >
                {saving ? "Guardando…" : "Guardar método"}
              </Button>
            </div>
          </div>
        )}
      </SideDrawer>
      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(next) => !next && setDeleting(null)}
        itemName={`método de resolución "${deleting?.value ?? ""}"`}
        consequence="Lo pueden referenciar decisiones determinísticas, playbooks de modus operandi y el descarte de cola; esas referencias quedarían sin método."
        onConfirm={() => {
          if (!deleting) return;
          const id = deleting.id;
          setDeleting(null);
          void run(
            () => deleteResolutionMethod({ data: { entryId: id } }),
            "No se pudo eliminar el método.",
          );
        }}
      />
    </section>
  );
}
