// Spanish copy for the stable error `code`s the API returns next to `detail`
// (backend: src/infrastructure/entrypoint/api/error_responses.py). One place
// for user-facing error wording: add a code here instead of matching on the
// raw message in a component.
//
// Two tiers:
// - SPECIFIC: a code that names one situation. Its copy wins over `detail`.
// - GENERIC: a category (not_found, conflict...). The backend's `detail` is
//   more precise, so it is shown when present; this copy is the fallback.

export type ErrorParams = Record<string, unknown>;
type Copy = string | ((params: ErrorParams) => string);

function modelSubject(params: ErrorParams): string {
  if (params.kind === "embedding") return "El modelo de embeddings configurado";
  if (params.kind === "llm") return "El modelo de lenguaje configurado";
  return "El modelo configurado";
}

function versionLabel(params: ErrorParams): string {
  return typeof params.version === "number" || typeof params.version === "string"
    ? `La versión v${params.version}`
    : "Esta versión";
}

export const SPECIFIC_ERROR_MESSAGES: Record<string, Copy> = {
  // LLM / embedding providers (17.11)
  "ai_provider.model_not_found": (p) =>
    `${modelSubject(p)} no existe o no está disponible. Pide al administrador que revise el nombre del despliegue.`,
  "ai_provider.authentication_failed": (p) =>
    `${modelSubject(p)} rechazó las credenciales de ARIA. Contacta al administrador.`,
  "ai_provider.rate_limited": (p) =>
    `${modelSubject(p)} recibió demasiadas solicitudes. Espera un momento e inténtalo de nuevo.`,
  "ai_provider.timeout": (p) =>
    `${modelSubject(p)} tardó demasiado en responder. Inténtalo de nuevo.`,
  "ai_provider.unavailable": (p) =>
    `${modelSubject(p)} no está disponible en este momento. Inténtalo de nuevo en unos minutos.`,

  // Configuration deploy (17.10)
  "configuration.not_tested": (p) =>
    `${versionLabel(p)} no tiene un test terminado. Corre un test de esta versión en Testing y espera a que termine antes de desplegarla.`,
  "configuration.version_not_found": (p) =>
    p.version != null
      ? `No existe la versión v${String(p.version)} de esta configuración.`
      : "No existe esa versión de la configuración.",
  "configuration.vector_store_requires_approval":
    "Esta versión cambia las generaciones del vector store que usa producción: despliégala con una solicitud de despliegue aprobada.",

  // Codes some routers already return inside `detail.code`.
  DRAFT_GENERATION_UNAVAILABLE:
    "El asistente no pudo generar el borrador ahora. Inténtalo de nuevo en unos minutos.",

  internal_error:
    "Ocurrió un error inesperado en el servidor. Inténtalo de nuevo y, si persiste, contacta a soporte.",
};

export const GENERIC_ERROR_MESSAGES: Record<string, string> = {
  bad_request: "La solicitud no es válida.",
  unauthorized: "Tu sesión terminó. Vuelve a iniciar sesión.",
  forbidden: "Tu rol no tiene permiso para esta acción.",
  not_found: "No encontramos lo que buscas. Puede que se haya eliminado.",
  method_not_allowed: "Esta acción no está disponible.",
  conflict: "Alguien cambió estos datos mientras trabajabas. Recarga e inténtalo de nuevo.",
  payload_too_large: "El archivo o la solicitud supera el tamaño permitido.",
  validation_error: "Revisa los datos: hay campos con valores no válidos.",
  request_validation: "Revisa los datos: hay campos con valores no válidos.",
  domain_error: "No se pudo completar la operación.",
  rate_limited: "Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.",
  bad_gateway: "Un servicio externo no respondió correctamente. Inténtalo de nuevo.",
  unavailable:
    "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
  timeout: "El servicio tardó demasiado en responder. Inténtalo de nuevo.",
};

const STATUS_CODES: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  405: "method_not_allowed",
  409: "conflict",
  413: "payload_too_large",
  422: "validation_error",
  429: "rate_limited",
  500: "internal_error",
  502: "bad_gateway",
  503: "unavailable",
  504: "timeout",
};

export const DEFAULT_ERROR_MESSAGE = "No se pudo completar la operación. Inténtalo de nuevo.";

/** Copy for a specific code, or null when the code is unknown/generic. */
export function specificErrorMessage(code: string | null, params: ErrorParams = {}): string | null {
  if (!code) return null;
  const copy = SPECIFIC_ERROR_MESSAGES[code];
  if (copy === undefined) return null;
  return typeof copy === "function" ? copy(params) : copy;
}

/** Category copy for a generic code or, failing that, the HTTP status. */
export function genericErrorMessage(code: string | null, status: number | null): string | null {
  if (code && GENERIC_ERROR_MESSAGES[code]) return GENERIC_ERROR_MESSAGES[code];
  const byStatus = status != null ? STATUS_CODES[status] : undefined;
  if (byStatus) {
    return GENERIC_ERROR_MESSAGES[byStatus] ?? specificErrorMessage(byStatus);
  }
  if (status != null && status >= 500) return GENERIC_ERROR_MESSAGES.unavailable;
  return null;
}
