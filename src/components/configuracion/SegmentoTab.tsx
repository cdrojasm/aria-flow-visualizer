import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { Switch } from "@/components/ui/switch";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import {
  defaultSegmentAgent,
  defaultSegmentMonitoring,
  emptyFilterGroup,
  DEFAULT_SEGMENT_CODE,
  DEFAULT_SEGMENT_LABEL,
  isDefaultSegment,
  type SegmentCode,
  type SegmentSettings,
} from "@/data/configs";
import { FilterGroupBuilder } from "./FilterGroupBuilder";

/* ─── Segmento tab ────────────────────────────────────────
   Segment keys come from the channel_library_port.py catalog now (see
   biblioteca.tsx's "Segmentos" tab), not a fixed 2-value enum - this tab
   renders whatever keys the config's segments dict has. Order is the tie-
   break ResolveAlertSegmentUseCase uses when more than one enabled
   segment's filter matches the same alert - editable here via
   drag-and-drop (native HTML5 DnD, no library: a handful of channels at
   most), per configuration version, deliberately NOT in the channel
   catalog itself (catalog is global/config-independent, this ordering
   is per-draft). */

export function SegmentoTab({
  value,
  onChange,
  channels,
  disabled,
  channelsOnly = false,
  allowChannelManagement = false,
  allowProcessingToggle = true,
  activeCodes = null,
  catalogLoaded = false,
  readOnlyVersion = false,
}: {
  value: Record<SegmentCode, SegmentSettings>;
  onChange: (segments: Record<SegmentCode, SegmentSettings>) => void;
  channels: { code: string; name: string }[];
  disabled?: boolean;
  /** General configuration owns channel availability; routing rules belong
   * exclusively to the channel-manager segment-configuration workspace. */
  channelsOnly?: boolean;
  /** Only Manager and Release Manager own membership of a configuration. */
  allowChannelManagement?: boolean;
  /** Only Manager and Release Manager can enable processing for a channel. */
  allowProcessingToggle?: boolean;
  /** Codes active in the catalog. When given, only those segments (plus the
   * default one) are shown - the channel manager's view follows what a Manager
   * activates/deactivates in Biblioteca → Segmentos. `value` and `onChange`
   * still carry every segment, so hidden ones are never dropped. */
  activeCodes?: ReadonlySet<string> | null;
  /** `channels` is the loaded list of active catalog segments. */
  catalogLoaded?: boolean;
  /** A saved version is on screen: say what it is missing and how to add it. */
  readOnlyVersion?: boolean;
}) {
  const [draggedCode, setDraggedCode] = useState<string | null>(null);
  const [removingCode, setRemovingCode] = useState<string | null>(null);
  // The fallback segment is rendered apart, always last (see DefaultSegmentCard).
  const allOrderedCodes = Object.keys(value)
    .filter((code) => !isDefaultSegment(code))
    .sort((a, b) => value[a].order - value[b].order);
  const orderedCodes = activeCodes
    ? allOrderedCodes.filter((code) => activeCodes.has(code))
    : allOrderedCodes;
  // Active in the catalog but not part of this configuration yet: only a
  // Manager / Release Manager can add them (allowChannelManagement).
  const activeNotInConfig = activeCodes
    ? channels.filter((c) => activeCodes.has(c.code) && !(c.code in value))
    : [];
  const channelLabels = Object.fromEntries(channels.map((c) => [c.code, c.name]));
  const availableToAdd = channels.filter((c) => !(c.code in value));
  const inactiveInCatalog = (code: string) =>
    catalogLoaded && !channels.some((c) => c.code === code);

  const updateSegment = (code: SegmentCode, patch: Partial<SegmentSettings>) =>
    onChange({ ...value, [code]: { ...value[code], ...patch } });

  const addChannel = (channelId: string) => {
    onChange({
      ...value,
      [channelId]: {
        enabled: false,
        filter: emptyFilterGroup(),
        monitoring: defaultSegmentMonitoring(),
        agent: defaultSegmentAgent(),
        order: allOrderedCodes.length,
      },
    });
  };

  const confirmRemoveChannel = () => {
    if (!removingCode) return;
    const next = { ...value };
    delete next[removingCode];
    onChange(next);
    setRemovingCode(null);
  };

  const reorder = (targetCode: string) => {
    if (!draggedCode || draggedCode === targetCode) return;
    const next = orderedCodes.filter((c) => c !== draggedCode);
    next.splice(orderedCodes.indexOf(targetCode), 0, draggedCode);
    const patched = { ...value };
    next.forEach((code, index) => {
      patched[code] = { ...patched[code], order: index };
    });
    onChange(patched);
  };

  return (
    <div className="space-y-6">
      <p className="text-[12px] text-text-secondary">
        Los segmentos los administra un Manager o Release Manager en{" "}
        <Link to="/biblioteca" search={{ tab: "segmentos" }} className="text-primary underline">
          Biblioteca → Segmentos
        </Link>
        {channelsOnly ? (
          ". Aquí solo se habilita o deshabilita el procesamiento por segmento."
        ) : (
          <>
            . Los valores de punto de integración, regla disparada y tipo de evento en{" "}
            <Link to="/biblioteca" className="text-primary underline">
              Biblioteca → Catálogos de eventos
            </Link>
            .
          </>
        )}
      </p>

      {!disabled && allowChannelManagement && availableToAdd.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-card rounded-xl border border-border p-4">
          <span className="text-[11px] font-medium text-text-secondary">
            Agregar segmento a esta configuración:
          </span>
          {availableToAdd.map((channel) => (
            <button
              key={channel.code}
              type="button"
              onClick={() => addChannel(channel.code)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary border border-primary/30 rounded-md px-2.5 py-1 hover:bg-primary/10"
            >
              <Plus className="h-3 w-3" /> {channel.name}
            </button>
          ))}
        </div>
      )}

      {readOnlyVersion && availableToAdd.length > 0 && (
        <p
          data-testid="segments-missing-in-version"
          className="text-[12px] text-text-secondary bg-card rounded-xl border border-dashed border-border p-4"
        >
          Esta versión es de solo lectura y no incluye:{" "}
          <strong className="text-text-primary">
            {availableToAdd.map((c) => c.name).join(", ")}
          </strong>
          . Crea una versión nueva basada en ella para activarlos.
        </p>
      )}

      {!allowChannelManagement && activeNotInConfig.length > 0 && (
        <p
          data-testid="segments-pending-membership"
          className="text-[12px] text-text-secondary bg-card rounded-xl border border-dashed border-border p-4"
        >
          Segmentos activos que aún no están en esta configuración:{" "}
          <strong className="text-text-primary">
            {activeNotInConfig.map((c) => c.name).join(", ")}
          </strong>
          . Un Manager o Release Manager debe agregarlos para configurarlos aquí.
        </p>
      )}

      {orderedCodes.map((code) => (
        <section
          key={code}
          draggable={!disabled && !channelsOnly && allowChannelManagement}
          onDragStart={() => !channelsOnly && setDraggedCode(code)}
          onDragOver={(e) => !channelsOnly && e.preventDefault()}
          onDrop={() => !channelsOnly && reorder(code)}
          onDragEnd={() => setDraggedCode(null)}
          className={`bg-card rounded-xl border border-border shadow-[0_1px_4px_rgba(0,0,0,0.06)] ${draggedCode === code ? "opacity-50" : ""}`}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-border">
            <div className="flex items-center gap-3">
              {!disabled && !channelsOnly && allowChannelManagement && (
                <GripVertical className="h-4 w-4 text-text-secondary cursor-grab shrink-0" />
              )}
              <div>
                <h2 className="text-[14px] font-semibold text-text-primary">
                  {channelLabels[code] ?? code}
                  {inactiveInCatalog(code) && (
                    <span className="ml-2 text-[10px] font-medium uppercase text-text-secondary">
                      Inactivo en Biblioteca
                    </span>
                  )}
                </h2>
                <p className="text-[12px] text-text-secondary mt-0.5">
                  {channelsOnly
                    ? "Habilita o deshabilita el procesamiento para este segmento."
                    : allowProcessingToggle
                      ? "Enciende el procesamiento de este segmento y define, con condiciones AND/OR, qué eventos maneja."
                      : "Define, con condiciones AND/OR, qué eventos maneja. El procesamiento lo habilita o deshabilita un Manager o Release Manager."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Switch
                checked={value[code].enabled}
                onCheckedChange={(enabled) => updateSegment(code, { enabled })}
                disabled={
                  disabled ||
                  !allowProcessingToggle ||
                  (inactiveInCatalog(code) && !value[code].enabled)
                }
                aria-label={`Procesamiento para ${channelLabels[code] ?? code}`}
                title={
                  !allowProcessingToggle
                    ? "Sólo un Manager o Release Manager puede habilitar o deshabilitar el procesamiento."
                    : inactiveInCatalog(code)
                      ? "Actívalo primero en Biblioteca → Segmentos."
                      : undefined
                }
              />
              {!disabled &&
                !channelsOnly &&
                allowChannelManagement &&
                // An active catalog segment is always part of the draft.
                (!catalogLoaded || inactiveInCatalog(code)) && (
                  <button
                    type="button"
                    title="Quitar segmento de esta configuración"
                    onClick={() => setRemovingCode(code)}
                    className="text-text-secondary hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
            </div>
          </div>
          {!channelsOnly && (
            <div className="p-6">
              <FilterGroupBuilder
                value={value[code].filter}
                onChange={(filter) => updateSegment(code, { filter })}
                disabled={disabled}
              />
            </div>
          )}
        </section>
      ))}
      {DEFAULT_SEGMENT_CODE in value && (
        <section
          data-testid="default-segment-card"
          className="bg-card rounded-xl border border-dashed border-border shadow-[0_1px_4px_rgba(0,0,0,0.06)]"
        >
          <div className="flex items-center justify-between px-6 py-4">
            <div>
              <h2 className="text-[14px] font-semibold text-text-primary">
                {DEFAULT_SEGMENT_LABEL}
              </h2>
              <p className="text-[12px] text-text-secondary mt-0.5">
                Atiende las alertas que no cumplen el filtro de ningún segmento habilitado. Siempre
                está activo y va de último; su agente y su evaluación se configuran en las pestañas
                Agente y Evaluación como cualquier otro segmento.
              </p>
            </div>
            <Switch
              checked
              disabled
              aria-label={`Procesamiento para ${DEFAULT_SEGMENT_LABEL}`}
              title="El segmento por defecto siempre está activo."
            />
          </div>
        </section>
      )}
      {orderedCodes.length === 0 && (
        <p className="text-[13px] text-text-secondary text-center py-8">
          {channelsOnly
            ? "No hay segmentos disponibles para habilitar. Agrégalos en Biblioteca → Segmentos."
            : "Sin segmentos activos en Biblioteca → Segmentos para configurar."}
        </p>
      )}

      <ConfirmDeleteDialog
        open={!!removingCode}
        onOpenChange={(open) => !open && setRemovingCode(null)}
        itemName={`segmento "${removingCode ? (channelLabels[removingCode] ?? removingCode) : ""}" de esta configuración`}
        consequence="Se pierden su filtro y ajustes de este segmento."
        onConfirm={confirmRemoveChannel}
      />
    </div>
  );
}
