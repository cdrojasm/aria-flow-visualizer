import type { AlertExpiry } from "@/lib/api/operations.functions";

/* Age of an open alert, shown in the queue next to its overdue flag. */

// 45 -> "45 min", 90 -> "1 h 30 min", 1500 -> "1 d 1 h".
export function formatAlertAge(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  if (total < 1440) {
    const rest = total % 60;
    return rest === 0 ? `${Math.floor(total / 60)} h` : `${Math.floor(total / 60)} h ${rest} min`;
  }
  const hours = Math.floor((total % 1440) / 60);
  return hours === 0 ? `${Math.floor(total / 1440)} d` : `${Math.floor(total / 1440)} d ${hours} h`;
}

export const AUTO_CLOSE_REASON_LABELS: Record<string, string> = {
  escalated_unattended: "Nadie la atendió dentro del plazo",
  stuck_processing: "El procesamiento no avanzó dentro del plazo",
};

export function isOverdue(expiry: AlertExpiry | null | undefined): boolean {
  return Boolean(expiry?.overdue_at) && !expiry?.auto_closed_at;
}

// Tooltip for the "Vencida" badge: the limit that was crossed.
export function overdueHint(expiry: AlertExpiry | null | undefined): string {
  const limit = expiry?.overdue_after_minutes;
  return limit
    ? `Superó el plazo de ${formatAlertAge(limit)} desde su llegada; se cierra sola si sigue abierta.`
    : "Superó el plazo configurado desde su llegada.";
}
