// Field-level errors from the API, so every create/edit form shows them on
// the input that caused them instead of a generic banner.
//
// The backend answers a duplicate name/code/value of any catalog or library
// entity (channels, taxonomies, flags, modus operandi, watchlists, tags,
// marcación, resolution methods, variables, vector stores, models,
// scenarios) with:
//   409 {"detail": "Ya existe un canal con el nombre \"X\".",
//        "code": "duplicate_value", "field": "name", "value": "X"}
// apiFetch turns that into Error("<path> -> 409: <body>").

export type ApiFieldError = { field: string; message: string };

function errorBody(error: unknown): { status: number; body: unknown } | null {
  if (!(error instanceof Error)) return null;
  const match = /->\s*(\d{3}):\s*([\s\S]*)$/.exec(error.message);
  if (!match) return null;
  try {
    return { status: Number(match[1]), body: JSON.parse(match[2]) };
  } catch {
    return { status: Number(match[1]), body: null };
  }
}

/** The duplicate-value conflict of a failed save, or null for any other error. */
export function apiFieldError(error: unknown): ApiFieldError | null {
  const parsed = errorBody(error);
  if (!parsed || parsed.status !== 409 || typeof parsed.body !== "object" || !parsed.body) {
    return null;
  }
  const body = parsed.body as { code?: unknown; field?: unknown; detail?: unknown };
  if (body.code !== "duplicate_value" || typeof body.field !== "string") return null;
  return {
    field: body.field,
    message: typeof body.detail === "string" ? body.detail : "Ese valor ya existe.",
  };
}

/** Message to show under the input bound to ``field`` (or one of ``fields``). */
export function fieldErrorFor(error: unknown, ...fields: string[]): string | undefined {
  const fieldError = apiFieldError(error);
  return fieldError && fields.includes(fieldError.field) ? fieldError.message : undefined;
}
