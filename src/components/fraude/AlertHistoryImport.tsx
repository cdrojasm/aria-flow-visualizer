import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pause, Play, Square, Undo2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  cancelAlertHistoryImport,
  createAlertHistoryImport,
  getAlertHistoryImport,
  importIdForFile,
  listAlertHistoryImports,
  pauseAlertHistoryImport,
  rememberImportForFile,
  resumeAlertHistoryImport,
  startAlertHistoryImport,
  undoAlertHistoryImport,
  uploadMissingParts,
  type AlertHistoryImport,
  type AlertHistoryImportStatus,
} from "@/lib/api/alertHistoryImports.functions";

// Manager-only: load a CSV export of already-decided alerts into the fraud
// history. Two checkpoints make it safe to interrupt: the server keeps every
// received part (choosing the same file again sends only the missing ones)
// and the worker saves its position after every batch (pause, resume or a
// crash continue from there, never loading a row twice).

const POLL_MS = 2_000;
const CONFIRM_WORD = "IMPORTAR";
const ACTIVE: AlertHistoryImportStatus[] = ["queued", "running", "undoing"];

const STATUS_LABEL: Record<AlertHistoryImportStatus, string> = {
  uploading: "Subiendo",
  queued: "En cola",
  running: "Procesando",
  paused: "En pausa",
  succeeded: "Terminada",
  failed: "Detenida por error",
  cancelled: "Cancelada",
  undoing: "Deshaciendo",
  undone: "Deshecha",
};

const nf = new Intl.NumberFormat("es-CO");

export function AlertHistoryImportDialog({
  open,
  onOpenChange,
  onFinished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFinished: () => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [uploaded, setUploaded] = useState<{ done: number; total: number } | null>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const stopUpload = useRef(false);

  const list = useQuery({
    queryKey: ["alertHistoryImports"],
    queryFn: listAlertHistoryImports,
    enabled: open,
  });
  const current = useQuery({
    queryKey: ["alertHistoryImport", selectedId],
    queryFn: () => getAlertHistoryImport(selectedId!),
    enabled: open && Boolean(selectedId),
    refetchInterval: (q) =>
      q.state.data && ACTIVE.includes(q.state.data.status) ? POLL_MS : false,
  });
  const record = current.data;

  const finishedNotified = useRef<string | null>(null);
  useEffect(() => {
    if (!record) return;
    const key = `${record.id}:${record.status}`;
    if (
      (record.status === "succeeded" || record.status === "undone") &&
      finishedNotified.current !== key
    ) {
      finishedNotified.current = key;
      onFinished();
      void queryClient.invalidateQueries({ queryKey: ["alertHistoryImports"] });
    }
  }, [record, onFinished, queryClient]);

  const refresh = (next: AlertHistoryImport) => {
    queryClient.setQueryData(["alertHistoryImport", next.id], next);
    void queryClient.invalidateQueries({ queryKey: ["alertHistoryImports"] });
  };
  const act = useMutation({
    mutationFn: ({ fn, id }: { fn: (id: string) => Promise<AlertHistoryImport>; id: string }) =>
      fn(id),
    onSuccess: refresh,
    onError: (error: Error) => setProblem(error.message),
  });

  const chooseFile = async (chosen: File | null) => {
    setProblem(null);
    setUploadNote(null);
    setFile(chosen);
    if (!chosen) return;
    // Resume target: the import this browser remembers for the file, or the
    // interrupted one picked in "Importaciones recientes" when it is the same
    // file (same name and size) - e.g. started from another browser.
    const selectedMatches =
      record?.status === "uploading" &&
      record.filename === chosen.name &&
      record.total_size_bytes === chosen.size;
    const previous = importIdForFile(chosen) ?? (selectedMatches ? record.id : null);
    if (!previous) {
      setSelectedId(null);
      return;
    }
    try {
      const existing = await getAlertHistoryImport(previous);
      setSelectedId(existing.id);
      rememberImportForFile(chosen, existing.id);
      if (existing.status === "uploading") {
        const have = existing.received_parts?.length ?? 0;
        setUploaded({ done: have, total: existing.total_parts });
        setUploadNote(
          `Este archivo ya se había empezado a subir: ${have} de ${existing.total_parts} partes están en el servidor. Al continuar se envían solo las que faltan.`,
        );
      }
    } catch {
      setSelectedId(null); // the import was removed or belongs to another environment
    }
  };

  const upload = async () => {
    if (!file) return;
    setProblem(null);
    setUploading(true);
    stopUpload.current = false;
    try {
      // Read it now rather than trusting the cached query: the resume must
      // never fall through to creating a second import for the same file.
      let target = selectedId ? await getAlertHistoryImport(selectedId) : null;
      if (target && target.status !== "uploading") target = null;
      if (!target) {
        target = await createAlertHistoryImport({
          filename: file.name,
          total_size_bytes: file.size,
        });
        rememberImportForFile(file, target.id);
        setSelectedId(target.id);
      }
      const result = await uploadMissingParts(
        target,
        file,
        (done, total) => setUploaded({ done, total }),
        () => stopUpload.current,
      );
      if (stopUpload.current) {
        setUploadNote(
          `Subida en pausa (${result.sent.length} partes enviadas en este intento). Vuelve a elegir el mismo archivo para continuar.`,
        );
        refresh(await getAlertHistoryImport(target.id));
        return;
      }
      refresh(await startAlertHistoryImport(target.id));
      setUploadNote(null);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setUploading(false);
    }
  };

  const canStart =
    Boolean(file) &&
    confirm.trim().toUpperCase() === CONFIRM_WORD &&
    !uploading &&
    (!record || record.status === "uploading");

  const processed = record ? Math.round(record.progress * 100) : 0;
  const recent = useMemo(() => (list.data ?? []).slice(0, 5), [list.data]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="alert-history-import-dialog">
        <DialogHeader>
          <DialogTitle>Importar histórico de alertas</DialogTitle>
          <DialogDescription>
            Carga un export de alertas ya decididas (formato ARIC) al histórico. Puedes cerrar esta
            ventana o recargar la página: la subida y el procesamiento se retoman donde iban, sin
            duplicar alertas.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <section className="space-y-2">
            <label className="block font-medium" htmlFor="alert-history-file">
              Archivo CSV
            </label>
            <Input
              id="alert-history-file"
              type="file"
              accept=".csv,text/csv"
              data-testid="alert-history-import-file"
              disabled={uploading}
              onChange={(e) => void chooseFile(e.target.files?.[0] ?? null)}
            />
            {uploadNote && (
              <p className="text-text-secondary" data-testid="alert-history-import-resume-note">
                {uploadNote}
              </p>
            )}
            {(!record || record.status === "uploading") && (
              <>
                <label className="block text-text-secondary" htmlFor="alert-history-confirm">
                  Escribe <b>{CONFIRM_WORD}</b> para confirmar: las alertas entran al histórico y a
                  los indicadores del Dashboard y el Monitor.
                </label>
                <div className="flex gap-2">
                  <Input
                    id="alert-history-confirm"
                    value={confirm}
                    data-testid="alert-history-import-confirm"
                    onChange={(e) => setConfirm(e.target.value)}
                    className="max-w-[180px]"
                  />
                  <Button
                    onClick={() => void upload()}
                    disabled={!canStart}
                    data-testid="alert-history-import-upload"
                  >
                    {uploading ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="mr-1 h-4 w-4" />
                    )}
                    {record?.status === "uploading" ? "Continuar subida" : "Subir e importar"}
                  </Button>
                  {uploading && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        stopUpload.current = true;
                      }}
                      data-testid="alert-history-import-stop-upload"
                    >
                      Pausar subida
                    </Button>
                  )}
                </div>
              </>
            )}
            {uploaded && (
              <div data-testid="alert-history-import-upload-progress">
                <Progress value={(uploaded.done / Math.max(uploaded.total, 1)) * 100} />
                <p className="mt-1 text-text-secondary">
                  Subida: {uploaded.done} de {uploaded.total} partes
                </p>
              </div>
            )}
          </section>

          {record && record.status !== "uploading" && (
            <section
              className="space-y-2 rounded-md border p-3"
              data-testid="alert-history-import-status"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{record.filename}</span>
                <span data-testid="alert-history-import-state" data-status={record.status}>
                  {STATUS_LABEL[record.status]}
                  {record.control !== "none" && " · solicitud en curso"}
                </span>
              </div>
              <Progress value={record.status === "undoing" ? 100 : processed} />
              <p className="text-text-secondary">
                {nf.format(record.rows_read)} filas leídas ({processed} %) ·{" "}
                <span data-testid="alert-history-import-created">
                  {nf.format(record.counters.created)}
                </span>{" "}
                creadas · {nf.format(record.counters.existing)} ya existían ·{" "}
                {nf.format(record.counters.reviewed)} con revisión de fraude ·{" "}
                <span data-testid="alert-history-import-invalid">
                  {nf.format(record.counters.invalid)}
                </span>{" "}
                inválidas
                {record.counters.deleted > 0 && (
                  <>
                    {" "}
                    ·{" "}
                    <span data-testid="alert-history-import-deleted">
                      {nf.format(record.counters.deleted)}
                    </span>{" "}
                    eliminadas por deshacer
                  </>
                )}
              </p>
              {record.error && <p className="text-[#991b1b]">{record.error}</p>}
              {record.errors.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-text-secondary">
                    Filas inválidas (primeras {record.errors.length})
                  </summary>
                  <ul className="mt-1 max-h-32 overflow-auto text-xs">
                    {record.errors.slice(0, 50).map((e) => (
                      <li key={e.row}>
                        Fila {e.row}: {e.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {(record.status === "queued" || record.status === "running") && (
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="alert-history-import-pause"
                    disabled={act.isPending || record.control !== "none"}
                    onClick={() => act.mutate({ fn: pauseAlertHistoryImport, id: record.id })}
                  >
                    <Pause className="mr-1 h-3 w-3" /> Pausar
                  </Button>
                )}
                {(record.status === "paused" || record.status === "failed") && (
                  <Button
                    size="sm"
                    data-testid="alert-history-import-resume"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ fn: resumeAlertHistoryImport, id: record.id })}
                  >
                    <Play className="mr-1 h-3 w-3" /> Reanudar
                  </Button>
                )}
                {["queued", "running", "paused", "failed"].includes(record.status) && (
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="alert-history-import-cancel"
                    disabled={act.isPending || record.control === "cancel"}
                    onClick={() => act.mutate({ fn: cancelAlertHistoryImport, id: record.id })}
                  >
                    <Square className="mr-1 h-3 w-3" /> Cancelar
                  </Button>
                )}
                {["succeeded", "paused", "failed", "cancelled"].includes(record.status) && (
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="alert-history-import-undo"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ fn: undoAlertHistoryImport, id: record.id })}
                  >
                    <Undo2 className="mr-1 h-3 w-3" /> Deshacer importación
                  </Button>
                )}
              </div>
            </section>
          )}

          {problem && (
            <p className="text-[#991b1b]" data-testid="alert-history-import-problem">
              {problem}
            </p>
          )}

          {recent.length > 0 && (
            <section>
              <p className="mb-1 font-medium">Importaciones recientes</p>
              <ul className="space-y-1" data-testid="alert-history-import-list">
                {recent.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {item.filename} · {STATUS_LABEL[item.status]} ·{" "}
                      {nf.format(item.counters.created)} creadas
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedId(item.id);
                        setUploaded(null);
                        setUploadNote(
                          item.status === "uploading"
                            ? "Vuelve a elegir el mismo archivo para enviar las partes que faltan."
                            : null,
                        );
                      }}
                    >
                      Ver
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
