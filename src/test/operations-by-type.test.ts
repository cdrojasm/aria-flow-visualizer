import { afterEach, describe, expect, it, vi } from "vitest";

import { listOperationsByType } from "@/lib/api/asyncOperations.functions";

const op = (id: string, type: string, status: string, createdAt: string) => ({
  id,
  operation_type: type,
  status,
  created_at: createdAt,
});

afterEach(() => vi.unstubAllGlobals());

describe("listOperationsByType", () => {
  it("asks per status, so a fresh operation is found even when the plain listing would hide it", async () => {
    // The unfiltered listing is an arbitrary slice: it would not include `new`.
    const byStatus: Record<string, unknown[]> = {
      PENDING: [op("new", "model_training", "PENDING", "2026-12-14T02:32:00Z")],
      DISPATCHED: [],
      RUNNING: [],
      SUCCEEDED: [
        op("old", "model_training", "SUCCEEDED", "2026-12-09T10:00:00Z"),
        op("other", "dataset.analyze", "SUCCEEDED", "2026-12-13T10:00:00Z"),
      ],
      FAILED: [op("bad", "model_training", "FAILED", "2026-12-12T10:00:00Z")],
      CANCELLED: [],
    };
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      const status = new URL(url, "http://x").searchParams.get("status") ?? "";
      return new Response(JSON.stringify(byStatus[status] ?? []), { status: 200 });
    });

    const result = await listOperationsByType("model_training");

    expect(result.map((o) => o.id)).toEqual(["new", "bad", "old"]);
    expect(urls).toHaveLength(6);
    expect(urls.every((u) => u.includes("status="))).toBe(true);
    // Active statuses are read in full; finished ones are capped.
    expect(urls.find((u) => u.includes("status=PENDING"))).toContain("limit=500");
    expect(urls.find((u) => u.includes("status=SUCCEEDED"))).toContain("limit=50");
  });
});
