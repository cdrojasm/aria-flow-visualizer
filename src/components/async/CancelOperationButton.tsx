import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Loader2 } from "lucide-react";
import { useState } from "react";

import { ConfirmCancelDialog } from "@/components/ui/confirm-cancel-dialog";
import { ActionButton } from "@/components/ui/DataTable";
import { cancelAsyncOperation } from "@/lib/api/asyncOperations.functions";

// Acción genérica "Cancelar" de una operación asíncrona pendiente o en
// curso. El backend la marca CANCELLED al instante (el worker se detiene en
// su siguiente paso) y revoca la tarea en segundo plano.
export function CancelOperationButton({
  operationId,
  label,
  onCancelled,
}: {
  operationId: string;
  label: string;
  onCancelled?: () => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const cancel = useMutation({
    mutationFn: () => cancelAsyncOperation({ data: { id: operationId } }),
    onSuccess: () => {
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["asyncOperation", operationId] });
      queryClient.invalidateQueries({ queryKey: ["asyncOperations"] });
      onCancelled?.();
    },
  });
  return (
    <>
      <ActionButton
        tone="danger"
        title={`Cancelar ${label}`}
        aria-label={`Cancelar ${label}`}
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
        title={`Cancelar ${label}`}
        consequence="Detiene el proceso: no se ejecutan más pasos y queda como «Cancelado». Lo que ya se hizo no se deshace ni se borra."
        pending={cancel.isPending}
        error={cancel.isError ? (cancel.error as Error).message : undefined}
        onConfirm={() => cancel.mutate()}
      />
    </>
  );
}
