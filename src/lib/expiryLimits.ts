import type { OperationalSettings } from "@/lib/api/operations.functions";

export const EXPIRY_MAX_MINUTES = 43200;

// Each pair is (overdue, auto-close) in minutes; 0 turns a stage off, and an
// auto-close that is on must come after the overdue flag (the backend checks
// the same rules).
export function validateExpiryLimits(
  s: Pick<
    OperationalSettings,
    | "escalatedOverdueMinutes"
    | "escalatedAutoCloseMinutes"
    | "stuckOverdueMinutes"
    | "stuckAutoCloseMinutes"
  >,
): string[] {
  const errors: string[] = [];
  for (const [name, overdue, close] of [
    ["escaladas", s.escalatedOverdueMinutes, s.escalatedAutoCloseMinutes],
    ["atascadas", s.stuckOverdueMinutes, s.stuckAutoCloseMinutes],
  ] as const) {
    const valid = (v: number) => Number.isInteger(v) && v >= 0 && v <= EXPIRY_MAX_MINUTES;
    if (!valid(overdue) || !valid(close)) {
      errors.push(`Alertas ${name}: usa minutos enteros entre 0 y ${EXPIRY_MAX_MINUTES}.`);
    } else if (overdue > 0 && close > 0 && close <= overdue) {
      errors.push(`Alertas ${name}: el autocierre debe ser posterior al plazo de vencida.`);
    }
  }
  return errors;
}
