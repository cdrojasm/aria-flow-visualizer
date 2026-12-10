const OPERATIONS_TIME_ZONE = "America/Bogota";

export function formatOperationsDateTime(value: Date | string): string {
  const date =
    value instanceof Date
      ? value
      : new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}-05:00`);
  if (!Number.isFinite(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: OPERATIONS_TIME_ZONE,
  })
    .format(date)
    .replaceAll(".", "")
    .replaceAll(" de ", " ");
}

export function formatOperationsTime(value: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: OPERATIONS_TIME_ZONE,
  }).format(value);
}
