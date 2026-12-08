import { toast } from "sonner";

import { apiErrorMessage } from "@/lib/api/errors";

/** Show a failed action as a toast with its Spanish message (see errorCatalog). */
export function toastApiError(error: unknown, fallback?: string): void {
  toast.error(apiErrorMessage(error, fallback));
}
