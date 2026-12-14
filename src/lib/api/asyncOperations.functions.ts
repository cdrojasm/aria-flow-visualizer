import { apiFetch } from "./client";

// Minimal client for the backend's generic /async-operations polling API
// (../backend, src/infrastructure/entrypoint/api/routers/async_operations_router.py)
// - used to poll progress of any long-running job dispatched via that
// abstraction, model training (models.functions.ts) included.

export type AsyncOperationStatus =
  "PENDING" | "DISPATCHED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export const ACTIVE_ASYNC_OPERATION_STATUSES: ReadonlySet<string> = new Set([
  "PENDING",
  "DISPATCHED",
  "RUNNING",
]);

export type AsyncOperationResponse = {
  id: string;
  operation_type: string;
  status: AsyncOperationStatus;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  dispatched_at: string | null;
  execution_backend: string | null;
  external_id: string | null;
};

export function getAsyncOperation({
  data,
}: {
  data: { id: string };
}): Promise<AsyncOperationResponse> {
  return apiFetch(`/api/v0/async-operations/${encodeURIComponent(data.id)}`);
}

export function listAsyncOperations({
  data,
}: {
  data?: { status?: AsyncOperationStatus; limit?: number };
} = {}): Promise<AsyncOperationResponse[]> {
  const params = new URLSearchParams();
  if (data?.status) params.set("status", data.status);
  if (data?.limit) params.set("limit", String(data.limit));
  const query = params.size ? `?${params}` : "";
  return apiFetch(`/api/v0/async-operations${query}`);
}

/**
 * Operations of one kind, newest first. The unfiltered listing is a slice of
 * 100 that the API does not order by date (its key is the random operation
 * id), so with a few hundred operations on record a fresh one can be missing
 * from it. Asking per status is exact: active operations are few, and the
 * finished ones are capped per status.
 */
export async function listOperationsByType(
  operationType: string,
  { finishedPerStatus = 50 }: { finishedPerStatus?: number } = {},
): Promise<AsyncOperationResponse[]> {
  const statuses: AsyncOperationStatus[] = [
    "PENDING",
    "DISPATCHED",
    "RUNNING",
    "SUCCEEDED",
    "FAILED",
    "CANCELLED",
  ];
  const pages = await Promise.all(
    statuses.map((status) =>
      listAsyncOperations({
        data: {
          status,
          limit: ACTIVE_ASYNC_OPERATION_STATUSES.has(status) ? 500 : finishedPerStatus,
        },
      }),
    ),
  );
  return pages
    .flat()
    .filter((operation) => operation.operation_type === operationType)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

// Cancels a pending/running operation at once (CANCELLED is final: its
// worker stops at its next write or step); revoking the task runs in the
// background. 409 when it already finished.
export function cancelAsyncOperation({
  data,
}: {
  data: { id: string };
}): Promise<AsyncOperationResponse> {
  return apiFetch(`/api/v0/async-operations/${encodeURIComponent(data.id)}/cancel`, {
    method: "POST",
  });
}
