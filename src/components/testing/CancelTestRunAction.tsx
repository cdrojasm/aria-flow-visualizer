import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Loader2 } from "lucide-react";
import { useState } from "react";

import { CANCEL_RUN_CONSEQUENCE } from "@/components/testing/runLifecycle";
import { ConfirmCancelDialog } from "@/components/ui/confirm-cancel-dialog";
import { ActionButton } from "@/components/ui/DataTable";
import { cancelTestRun } from "@/lib/api/testing.functions";

// "Cancelar" de una prueba: la API responde al instante (202) y la deja
// CANCELLING; el listado/detalle muestran "Cancelando…" por polling hasta
// CANCELLED.
export function CancelTestRunAction({
  runId,
  runName,
  size = "sm",
}: {
  runId: string;
  runName: string;
  size?: "sm" | "md";
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const cancel = useMutation({
    mutationFn: () => cancelTestRun({ data: { id: runId } }),
    onSuccess: () => {
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["testRuns"] });
      queryClient.invalidateQueries({ queryKey: ["testRun", runId] });
    },
  });
  return (
    <>
      <ActionButton
        tone="danger"
        size={size}
        title="Detener la prueba sin borrarla"
        aria-label={`Cancelar prueba ${runName}`}
        disabled={cancel.isPending}
        onClick={() => setOpen(true)}
        icon={
          cancel.isPending ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Ban className="h-3 w-3" />
          )
        }
      >
        Cancelar
      </ActionButton>
      <ConfirmCancelDialog
        open={open}
        onOpenChange={setOpen}
        title={`Cancelar prueba ${runName}`}
        consequence={CANCEL_RUN_CONSEQUENCE}
        pending={cancel.isPending}
        error={cancel.isError ? (cancel.error as Error).message : undefined}
        onConfirm={() => cancel.mutate()}
      />
    </>
  );
}
