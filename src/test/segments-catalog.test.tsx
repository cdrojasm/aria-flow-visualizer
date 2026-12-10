import type { ComponentType, ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SegmentoTab } from "@/components/configuracion/SegmentoTab";
import {
  buildSegmentsFromChannels,
  withCatalogSegments,
  DEFAULT_SEGMENT_CODE,
  segmentsActiveInCatalog,
} from "@/data/configs";
import {
  CHANNEL_LIBRARY_ACTIVE_KEY,
  CHANNEL_LIBRARY_ALL_KEY,
  CHANNEL_LIBRARY_KEY,
} from "@/lib/api/channelLibrary.functions";
import { Route } from "@/routes/biblioteca";

// Biblioteca → Segmentos (formerly "Canales"): admin-only tab (16.5), new
// segments start inactive (16.3) and the channel manager's configuration view
// follows the catalog's active segments (16.6).

const BibliotecaPage = Route.options.component as ComponentType;

let currentUser: { name: string; role: string; permissions: string[] };

vi.mock("@/components/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/hooks/useRole", () => ({
  useRole: () => ({ user: currentUser, role: currentUser.role, signIn: vi.fn(), logout: vi.fn() }),
}));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));

const ENTRY = {
  id: "seg-1",
  code: "tarjetas",
  name: "Tarjetas",
  description: "",
  active: true,
  created_at: "2026-12-07T10:00:00Z",
  updated_at: "2026-12-07T10:00:00Z",
};
let createBody: Record<string, unknown> | undefined;
let listCalls: string[];

const server = setupServer(
  http.get("*/api/v0/library/channels", ({ request }) => {
    listCalls.push(new URL(request.url).searchParams.get("active_only") ?? "");
    return HttpResponse.json([ENTRY]);
  }),
  http.post("*/api/v0/library/channels", async ({ request }) => {
    createBody = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ ...ENTRY, id: "seg-2", ...createBody }, { status: 201 });
  }),
  http.get("*/api/v0/vector-store-instances", () => HttpResponse.json([])),
  http.get("*/api/v0/library/taxonomies", () => HttpResponse.json([])),
  http.get("*/api/v0/library/modus-operandi", () => HttpResponse.json([])),
  http.get("*/api/v0/library/flags", () => HttpResponse.json([])),
  http.get("*/api/v0/library/similar-cases", () => HttpResponse.json([])),
  http.get("*/api/v0/tag-catalog", () => HttpResponse.json([])),
);

function renderBiblioteca() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <BibliotecaPage />
    </QueryClientProvider>,
  );
}

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  createBody = undefined;
  listCalls = [];
  localStorage.clear();
});

describe("Biblioteca → Segmentos", () => {
  it.each([
    { name: "Mara Manager", role: "manager", permissions: ["library", "segments"] },
    { name: "Rita Release", role: "release_manager", permissions: ["configuration", "segments"] },
  ])("is shown to $role, renamed, and a new segment starts inactive", async (admin) => {
    currentUser = admin;
    const user = userEvent.setup();
    renderBiblioteca();

    expect(screen.queryByRole("button", { name: "Canales" })).toBeNull();
    await user.click(await screen.findByRole("button", { name: "Segmentos" }));
    expect(await screen.findByText("Tarjetas")).toBeInTheDocument();
    expect(listCalls).toContain("false");

    await user.click(screen.getByRole("button", { name: "Nuevo segmento" }));
    // No way to create it active: it always starts inactive.
    expect(screen.getByTestId("segment-starts-inactive")).toHaveTextContent("inactivo");
    expect(screen.queryByRole("switch")).toBeNull();
    await user.type(screen.getByPlaceholderText("Tarjetas"), "Web");
    await user.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => expect(createBody).toMatchObject({ name: "Web" }));
    expect(createBody).not.toHaveProperty("active");
  });

  it("opens a remembered legacy 'canales' tab as Segmentos", async () => {
    currentUser = { name: "Mara Manager", role: "manager", permissions: ["library", "segments"] };
    localStorage.setItem(
      "aria.biblioteca.activeTab.v1",
      JSON.stringify({ activeTab: "canales", activeKnowledgeTab: "vector-store" }),
    );
    renderBiblioteca();

    expect(await screen.findByRole("button", { name: "Nuevo segmento" })).toBeInTheDocument();
  });

  it("is hidden from the channel manager, even when it was the remembered tab", async () => {
    currentUser = {
      name: "Carla Channel",
      role: "channel_manager",
      permissions: ["library", "configuration"],
    };
    localStorage.setItem(
      "aria.biblioteca.activeTab.v1",
      JSON.stringify({ activeTab: "segmentos", activeKnowledgeTab: "vector-store" }),
    );
    renderBiblioteca();

    expect(await screen.findByRole("button", { name: "Base de conocimiento" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Segmentos" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nuevo segmento" })).toBeNull();
    // Never asks for the inactive entries (admin-only on the backend).
    expect(listCalls).not.toContain("false");
  });
});

describe("segment catalog cache", () => {
  it("keeps active-only and full lists apart but refreshes both on a prefix invalidation", async () => {
    expect(CHANNEL_LIBRARY_ACTIVE_KEY).not.toEqual(CHANNEL_LIBRARY_ALL_KEY);
    const client = new QueryClient();
    client.setQueryData(CHANNEL_LIBRARY_ACTIVE_KEY, [ENTRY]);
    client.setQueryData(CHANNEL_LIBRARY_ALL_KEY, [ENTRY, { ...ENTRY, id: "x", active: false }]);
    expect(client.getQueryData<unknown[]>(CHANNEL_LIBRARY_ACTIVE_KEY)).toHaveLength(1);

    await client.invalidateQueries({ queryKey: CHANNEL_LIBRARY_KEY });

    expect(client.getQueryState(CHANNEL_LIBRARY_ACTIVE_KEY)?.isInvalidated).toBe(true);
    expect(client.getQueryState(CHANNEL_LIBRARY_ALL_KEY)?.isInvalidated).toBe(true);
  });
});

describe("channel manager segment view", () => {
  const segments = buildSegmentsFromChannels([{ code: "tarjetas" }, { code: "web" }]);

  it("keeps only segments active in the catalog plus the default one", () => {
    expect(Object.keys(segmentsActiveInCatalog(segments, new Set(["web"])))).toEqual([
      "web",
      DEFAULT_SEGMENT_CODE,
    ]);
    expect(segmentsActiveInCatalog(segments, null)).toBe(segments);
  });

  it("hides deactivated segments and lists newly activated ones pending membership", () => {
    render(
      <SegmentoTab
        value={segments}
        onChange={() => undefined}
        channels={[
          { code: "web", name: "Web" },
          { code: "atm", name: "ATM" },
        ]}
        activeCodes={new Set(["web", "atm"])}
        allowProcessingToggle={false}
      />,
    );

    expect(screen.getByRole("heading", { name: "Web" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "tarjetas" })).toBeNull();
    expect(screen.getByTestId("segments-pending-membership")).toHaveTextContent("ATM");
  });
});

it("adds new catalog segments, switched off, to a copied base", () => {
  const base = buildSegmentsFromChannels([{ code: "tarjetas" }]);
  const merged = withCatalogSegments(base, [{ code: "tarjetas" }, { code: "nuevo" }]);
  expect(merged.nuevo.enabled).toBe(false);
  expect(merged.tarjetas).toBe(base.tarjetas);
});

describe("a draft follows the catalog", () => {
  const base = buildSegmentsFromChannels([{ code: "tarjetas" }, { code: "digital" }]);
  const enabled = { ...base, tarjetas: { ...base.tarjetas, enabled: true } };

  it("switches off a segment deactivated in Biblioteca and adds the new ones", () => {
    const synced = withCatalogSegments(enabled, [{ code: "digital" }, { code: "wealth" }]);
    expect(synced.tarjetas.enabled).toBe(false);
    expect(synced.wealth.enabled).toBe(false);
    expect(synced[DEFAULT_SEGMENT_CODE].enabled).toBe(true);
  });

  it("changes nothing when already in step or the catalog is not loaded", () => {
    expect(withCatalogSegments(enabled, [])).toBe(enabled);
    expect(withCatalogSegments(enabled, [{ code: "tarjetas" }, { code: "digital" }])).toBe(enabled);
  });
});
