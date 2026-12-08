// Errors thrown by apiFetch and how to show them to a person.
//
// `ApiError.message` keeps the historical `"<path> -> <status>: <body>"`
// shape on purpose: many components still parse it (`includes("409")`,
// `/"code":"X"/`). New code should read `status`/`code`/`params` instead
// and display `apiErrorMessage(error)`, never `error.message`.

import {
  DEFAULT_ERROR_MESSAGE,
  type ErrorParams,
  genericErrorMessage,
  specificErrorMessage,
} from "./errorCatalog";

export class ApiError extends Error {
  readonly path: string;
  readonly status: number;
  /** Stable code: top-level `code`, else a legacy `detail.code`. */
  readonly code: string | null;
  readonly params: ErrorParams;
  /** Backend `detail` as sent (string, object or list). */
  readonly detail: unknown;
  readonly body: unknown;

  constructor(path: string, status: number, rawBody: string) {
    super(`${path} -> ${status}: ${rawBody}`);
    this.name = "ApiError";
    this.path = path;
    this.status = status;
    let body: unknown = rawBody;
    try {
      body = rawBody ? (JSON.parse(rawBody) as unknown) : null;
    } catch {
      /* plain-text body, e.g. an nginx 502 page */
    }
    this.body = body;
    const record = isRecord(body) ? body : {};
    this.detail = record.detail;
    const nested = isRecord(record.detail) ? record.detail.code : undefined;
    this.code =
      typeof record.code === "string" ? record.code : typeof nested === "string" ? nested : null;
    this.params = isRecord(record.params) ? record.params : {};
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** HTTP status of a failed API call, or null for any other error. */
export function apiErrorStatus(error: unknown): number | null {
  return isApiError(error) ? error.status : null;
}

/** Stable error code of a failed API call, or null. */
export function apiErrorCode(error: unknown): string | null {
  return isApiError(error) ? error.code : null;
}

function presentableDetail(detail: unknown): string | null {
  if (typeof detail !== "string") return null;
  const text = detail.trim();
  // Never show a traceback or a raw JSON/HTML body.
  if (!text || text.length > 400 || /Traceback|^\s*[[{<]/.test(text)) return null;
  return text;
}

/**
 * Spanish message for any error a component may catch.
 *
 * Order: copy for a specific code > backend `detail` (the API's own words) >
 * copy for the status category > `fallback`. Non-API errors (network,
 * validation done in the browser) show their message when it is not a raw
 * technical string.
 */
export function apiErrorMessage(error: unknown, fallback = DEFAULT_ERROR_MESSAGE): string {
  if (isApiError(error)) {
    if (error.status === 401) return genericErrorMessage("unauthorized", 401) ?? fallback;
    return (
      specificErrorMessage(error.code, error.params) ??
      presentableDetail(error.detail) ??
      genericErrorMessage(error.code, error.status) ??
      fallback
    );
  }
  if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    return "No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.";
  }
  if (error instanceof Error && error.message && !/->\s*\d{3}/.test(error.message)) {
    return error.message;
  }
  return fallback;
}
