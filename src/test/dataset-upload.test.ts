import { afterEach, describe, expect, it, vi } from "vitest";

import { uploadDataset } from "@/lib/api/datasets.functions";

const PART = 5 * 1024 * 1024;

type Call = { url: string; method: string; headers: Record<string, string> };

function stubServer({ presign }: { presign: "ok" | "unavailable" | "off" }) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ url, method, headers: (init?.headers ?? {}) as Record<string, string> });
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    if (url === "/api/v0/datasets/uploads") {
      return json({
        upload_id: "u1",
        name: "big",
        part_size_bytes: PART,
        total_parts: 3,
        expires_at: "2030-01-01T00:00:00Z",
        presign_available: presign !== "off",
      });
    }
    if (url.endsWith("/presign")) {
      if (presign === "unavailable") return json({ detail: "no" }, 501);
      const body = JSON.parse(String(init?.body)) as { part_numbers: number[] };
      return json({
        parts: body.part_numbers.map((n) => ({
          part_number: n,
          url: `http://localhost/datasets/big.csv?partNumber=${n}&X-Amz-Signature=s`,
        })),
      });
    }
    if (url.startsWith("http://localhost/datasets/")) return new Response(null, { status: 200 });
    if (url.endsWith("/complete"))
      return json({ name: "big", status: "PENDING", async_operation_id: "op" }, 202);
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

function form() {
  const data = new FormData();
  data.append("file", new File([new Uint8Array(PART * 2 + 10)], "big.csv"));
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe("uploadDataset", () => {
  it("sends parts straight to the object store when the API signs them", async () => {
    const calls = stubServer({ presign: "ok" });
    const progress: number[] = [];
    const result = await uploadDataset({ data: form(), onProgress: (done) => progress.push(done) });

    const direct = calls.filter((c) => c.url.startsWith("http://localhost/datasets/"));
    expect(direct).toHaveLength(3);
    expect(direct.every((c) => c.method === "PUT")).toBe(true);
    // The signed URL carries its own credentials: no API bearer token or JSON header.
    expect(
      direct.every((c) => !("Authorization" in c.headers) && !("Content-Type" in c.headers)),
    ).toBe(true);
    expect(calls.some((c) => c.url.includes("/parts/"))).toBe(false);
    expect(result.async_operation_id).toBe("op");
    expect(progress.at(-1)).toBe(PART * 2 + 10);
  });

  it("falls back to API parts when signing is unavailable", async () => {
    const calls = stubServer({ presign: "unavailable" });
    await uploadDataset({ data: form() });

    expect(calls.filter((c) => c.url.includes("/parts/"))).toHaveLength(3);
    expect(calls.some((c) => c.url.startsWith("http://localhost/datasets/"))).toBe(false);
  });

  it("goes through the API without asking for URLs when the server does not offer them", async () => {
    const calls = stubServer({ presign: "off" });
    await uploadDataset({ data: form() });

    expect(calls.some((c) => c.url.endsWith("/presign"))).toBe(false);
    expect(calls.filter((c) => c.url.includes("/parts/"))).toHaveLength(3);
  });

  it("aborts the session when a part fails", async () => {
    const calls = stubServer({ presign: "off" });
    const original = globalThis.fetch as unknown as (
      u: string,
      i?: RequestInit,
    ) => Promise<Response>;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url.includes("/parts/2") ? new Response("boom", { status: 500 }) : original(url, init),
    );

    await expect(uploadDataset({ data: form() })).rejects.toThrow(/500/);
    expect(
      calls.some((c) => c.method === "DELETE" && c.url === "/api/v0/datasets/uploads/u1"),
    ).toBe(true);
    expect(calls.some((c) => c.url.endsWith("/complete"))).toBe(false);
  });
});
