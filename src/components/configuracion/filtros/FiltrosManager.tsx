import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Pencil, Plus, Power } from "lucide-react";
import { format, subDays } from "date-fns";
import { Button } from "@/components/ui/button";
import { ActionButton, DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { SideDrawer } from "@/components/ui/side-drawer";
import { Field } from "@/components/configuracion/shared/FormControls";
import {
  backfillFiltro,
  FILTRO_KIND_LABELS,
  FILTRO_SURFACE_LABELS,
  listFiltros,
  setFiltroActive,
  type Filtro,
} from "@/lib/api/filtros.functions";
import { FiltroEditor } from "./FiltroEditor";

/* Configuración → Filtros (backend docs/FILTROS.md §6): table of filtros
   with status, field, kind, surfaces and counting date; a stepped editor;
   activate / deactivate (audited, immediate) and the historical recount. */

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const match = text.match(/"detail":\s*"([^"]+)"/);
  return match ? match[1] : text;
}

const columns: DataTableColumn<Filtro>[] = [
  {
    key: "name",
    label: "Filtro",
    minWidth: 180,
    render: (f) => (
      <span>
        <span className="font-medium text-text-primary">{f.name}</span>
        {f.description && (
          <span className="block text-[11px] text-text-secondary">{f.description}</span>
        )}
      </span>
    ),
    sortValue: (f) => f.name,
    searchValue: (f) => `${f.name} ${f.description} ${f.binding.field_name}`,
  },
  {
    key: "status",
    label: "Estado",
    render: (f) => (
      <span
        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${
          f.status === "active" ? "bg-success/15 text-success" : "bg-muted text-text-secondary"
        }`}
      >
        {f.status === "active" ? "Activo" : "Inactivo"}
      </span>
    ),
    sortValue: (f) => f.status,
  },
  {
    key: "field",
    label: "Campo del esquema",
    minWidth: 150,
    render: (f) => (
      <span className="font-mono text-[12px]">
        {f.binding.field_name}
        <span className="ml-1 text-text-secondary">v{f.binding.schema_version}</span>
      </span>
    ),
    sortValue: (f) => f.binding.field_name,
  },
  {
    key: "kind",
    label: "Tipo",
    render: (f) => `${FILTRO_KIND_LABELS[f.kind]} · ${f.options.length} valores`,
    sortValue: (f) => f.kind,
  },
  {
    key: "surfaces",
    label: "Dónde se muestra",
    minWidth: 160,
    render: (f) => f.surfaces.map((s) => FILTRO_SURFACE_LABELS[s]).join(", ") || "—",
  },
  {
    key: "counting_since",
    label: "Cuenta desde",
    render: (f) =>
      f.counting_since ? format(new Date(f.counting_since), "yyyy-MM-dd HH:mm") : "—",
    sortValue: (f) => f.counting_since,
  },
];

function BackfillDrawer({ filtro, onClose }: { filtro: Filtro | null; onClose: () => void }) {
  const today = format(new Date(), "yyyy-MM-dd");
  const defaultFrom = format(subDays(new Date(), 30), "yyyy-MM-dd");
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(today);
  const run = useMutation({
    mutationFn: () => backfillFiltro(filtro!.id, { from_day: from, to_day: to }),
  });
  const close = () => {
    run.reset();
    setFrom(defaultFrom);
    setTo(today);
    onClose();
  };
  const inputClass =
    "w-full h-9 rounded-md border border-border bg-background px-3 text-[13px] focus:outline-none focus:border-primary";
  return (
    <SideDrawer
      open={filtro !== null}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      dirty={!run.isSuccess && (from !== defaultFrom || to !== today)}
      title={`Recalcular histórico de «${filtro?.name}»`}
      description="Cuenta en este filtro las alertas del rango que llegaron antes de activarlo. Corre en segundo plano (máximo 92 días) y las alertas ya contadas no cambian de bucket."
      footer={
        <>
          <button
            type="button"
            onClick={close}
            className="rounded-md px-3 py-2 text-[13px] text-text-secondary hover:text-text-primary"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={run.isPending || run.isSuccess || !from || !to}
            onClick={() => run.mutate()}
            className="rounded-md bg-primary px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50"
          >
            Recalcular
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Desde">
          <input
            type="date"
            aria-label="Desde"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Hasta">
          <input
            type="date"
            aria-label="Hasta"
            value={to}
            max={today}
            onChange={(e) => setTo(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      {run.isSuccess && (
        <p className="text-[12px] text-success" role="status">
          Recálculo en curso (operación {run.data.async_operation_id}). Los tableros se actualizan
          al terminar.
        </p>
      )}
      {run.isError && (
        <p className="text-[12px] text-danger" role="alert">
          {errorText(run.error)}
        </p>
      )}
    </SideDrawer>
  );
}

export function FiltrosManager() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Filtro | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [backfilling, setBackfilling] = useState<Filtro | null>(null);
  const filtrosQuery = useQuery({ queryKey: ["filtros", "all"], queryFn: () => listFiltros() });
  const toggle = useMutation({
    mutationFn: (filtro: Filtro) => setFiltroActive(filtro.id, filtro.status !== "active"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["filtros"] });
      void queryClient.invalidateQueries({ queryKey: ["alertSchema", "usage"] });
    },
  });
  const openEditor = (filtro: Filtro | null) => {
    setEditing(filtro);
    setEditorOpen(true);
  };

  return (
    <div className="space-y-3" data-testid="filtros-manager">
      <p className="text-[12px] text-text-secondary">
        Los filtros cortan Dashboard, Monitor e Histórico por un campo del esquema activo, con
        etiquetas legibles. Mientras un filtro está activo, el esquema no puede quitar ni cambiar su
        campo. Máximo 8 activos.
      </p>
      {toggle.isError && (
        <p className="text-[12px] text-danger" role="alert">
          {errorText(toggle.error)}
        </p>
      )}
      <DataTable
        storageKey="config-filtros-v1"
        title="Filtros"
        itemLabel="filtro"
        rows={filtrosQuery.data ?? []}
        rowKey={(f) => f.id}
        columns={columns}
        defaultSort={{ key: "name", dir: "asc" }}
        isLoading={filtrosQuery.isLoading}
        error={filtrosQuery.isError ? errorText(filtrosQuery.error) : undefined}
        emptyLabel="Aún no hay filtros. Crea uno para cortar los tableros por un campo del esquema."
        searchPlaceholder="Buscar filtro o campo…"
        tableActions={
          <Button size="sm" className="h-[30px] gap-1 text-[11px]" onClick={() => openEditor(null)}>
            <Plus className="h-3.5 w-3.5" /> Nuevo filtro
          </Button>
        }
        actionsWidth={260}
        actions={(filtro) => (
          <>
            <ActionButton
              icon={<Pencil className="h-3 w-3" />}
              aria-label={`Editar ${filtro.name}`}
              onClick={() => openEditor(filtro)}
            >
              Editar
            </ActionButton>
            <ActionButton
              icon={<Power className="h-3 w-3" />}
              aria-label={`${filtro.status === "active" ? "Desactivar" : "Activar"} ${filtro.name}`}
              disabled={toggle.isPending}
              onClick={() => toggle.mutate(filtro)}
            >
              {filtro.status === "active" ? "Desactivar" : "Activar"}
            </ActionButton>
            {filtro.status === "active" && (
              <ActionButton
                icon={<History className="h-3 w-3" />}
                aria-label={`Recalcular histórico de ${filtro.name}`}
                onClick={() => setBackfilling(filtro)}
              >
                Histórico
              </ActionButton>
            )}
          </>
        )}
      />
      <FiltroEditor open={editorOpen} filtro={editing} onClose={() => setEditorOpen(false)} />
      <BackfillDrawer filtro={backfilling} onClose={() => setBackfilling(null)} />
    </div>
  );
}
