import { afterEach, describe, expect, it, vi } from "vitest";

import { ACCESS_TOKEN_KEY } from "@/lib/api/client";
import { downloadDatasetTemplate } from "@/lib/api/datasets.functions";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("downloadDatasetTemplate", () => {
  it("sends the session token, which the API requires for the template", async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, "session-token");
    const fetchMock = vi.fn(async () => new Response("a,b\n", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} }),
    );

    await downloadDatasetTemplate("mi dataset");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v0/datasets/mi%20dataset/template");
    expect(init.headers).toEqual({ Authorization: "Bearer session-token" });
  });

  it("surfaces a 401 as an error instead of saving an error page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 401 })),
    );
    await expect(downloadDatasetTemplate("x")).rejects.toThrow(/401/);
  });
});
