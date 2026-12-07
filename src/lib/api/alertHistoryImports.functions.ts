import { apiFetch } from "./client";

// Alert-history import (manager): a CSV export of already-decided alerts is
// uploaded in resumable 5 MiB parts and loaded by the data worker in
// checkpointed slices. Resuming = ask the server which parts it already has
// and send only the rest; the processing checkpoint lives server-side.

export type AlertHistoryImportStatus =
  | "uploading"
  | "queued"
  | "running"
  | "paused"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "undoing"
  | "undone";

export type AlertHistoryImportMapping = {
  event_id_column: string;
  event_time_column: string;
  first_decision_column: string;
  analyst_decision_column: string;
  truth_column: string;
  first_mark_time_column: string;
  last_mark_time_column: string;
  mark_reason_column: string;
  history_column: string;
  first_decision_values: Record<string, string>;
  analyst_decision_values: Record<string, string>;
  truth_values: Record<string, string>;
  history_keys: Record<string, string>;
  timezone: string;
  max_history_entries: number;
};

export type AlertHistoryImport = {
  id: string;
  filename: string;
  status: AlertHistoryImportStatus;
  control: "none" | "pause" | "cancel";
  total_size_bytes: number;
  part_size_bytes: number;
  total_parts: number;
  received_parts: number[] | null;
  rows_read: number;
  bytes_read: number;
  progress: number;
  undo_rows_read: number;
  counters: {
    created: number;
    existing: number;
    reviewed: number;
    invalid: number;
    deleted: number;
  };
  errors: { row: number; reason: string }[];
  error: string | null;
  mapping: AlertHistoryImportMapping;
  created_by: string;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  slices: number;
};

const BASE = "/api/v0/alert-history-imports";
const PART_RETRIES = 3;

export function listAlertHistoryImports(): Promise<AlertHistoryImport[]> {
  return apiFetch(BASE);
}

export function getAlertHistoryImport(id: string): Promise<AlertHistoryImport> {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}`);
}

export function createAlertHistoryImport(data: {
  filename: string;
  total_size_bytes: number;
  mapping?: Partial<AlertHistoryImportMapping>;
}): Promise<AlertHistoryImport> {
  return apiFetch(BASE, { method: "POST", body: JSON.stringify(data) });
}

async function putPart(id: string, partNumber: number, body: Blob): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= PART_RETRIES; attempt += 1) {
    try {
      await apiFetch<void>(`${BASE}/${encodeURIComponent(id)}/parts/${partNumber}`, {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream" },
        body,
      });
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
  throw lastError;
}

/** Sends the parts the server does not have yet (all of them the first
 * time, only the missing ones after a reload or a dropped connection). */
export async function uploadMissingParts(
  record: AlertHistoryImport,
  file: File,
  onProgress?: (uploadedParts: number, totalParts: number) => void,
  shouldStop?: () => boolean,
): Promise<{ sent: number[] }> {
  const fresh = await getAlertHistoryImport(record.id);
  const have = new Set(fresh.received_parts ?? []);
  const sent: number[] = [];
  onProgress?.(have.size, fresh.total_parts);
  for (let part = 1; part <= fresh.total_parts; part += 1) {
    if (have.has(part)) continue;
    if (shouldStop?.()) break;
    const start = (part - 1) * fresh.part_size_bytes;
    const end = Math.min(start + fresh.part_size_bytes, file.size);
    await putPart(fresh.id, part, file.slice(start, end, "application/octet-stream"));
    have.add(part);
    sent.push(part);
    onProgress?.(have.size, fresh.total_parts);
  }
  return { sent };
}

function action(id: string, name: "start" | "pause" | "resume" | "cancel" | "undo") {
  return apiFetch<AlertHistoryImport>(`${BASE}/${encodeURIComponent(id)}/${name}`, {
    method: "POST",
  });
}

export const startAlertHistoryImport = (id: string) => action(id, "start");
export const pauseAlertHistoryImport = (id: string) => action(id, "pause");
export const resumeAlertHistoryImport = (id: string) => action(id, "resume");
export const cancelAlertHistoryImport = (id: string) => action(id, "cancel");
export const undoAlertHistoryImport = (id: string) => action(id, "undo");

/** Browser checkpoint: which import a given file belongs to, so choosing the
 * same file again (after a reload) resumes instead of starting over. */
const RESUME_KEY = "aria.alertHistoryImport.files";

export function fileFingerprint(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function rememberImportForFile(file: File, importId: string): void {
  try {
    const map = JSON.parse(localStorage.getItem(RESUME_KEY) ?? "{}") as Record<string, string>;
    map[fileFingerprint(file)] = importId;
    localStorage.setItem(RESUME_KEY, JSON.stringify(map));
  } catch {
    // Storage unavailable: the import list still lets the user resume.
  }
}

export function importIdForFile(file: File): string | null {
  try {
    const map = JSON.parse(localStorage.getItem(RESUME_KEY) ?? "{}") as Record<string, string>;
    return map[fileFingerprint(file)] ?? null;
  } catch {
    return null;
  }
}
