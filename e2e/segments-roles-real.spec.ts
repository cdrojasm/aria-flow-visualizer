import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";

// Biblioteca → Segmentos (formerly "Canales"; API still /library/channels),
// PENDIENTES §16.2–16.6, against the real stack through nginx (no mocks):
// - manager and release manager: see the "Segmentos" tab, create segments
//   that always start inactive (even if the request asks otherwise) and
//   activate/deactivate them;
// - channel manager: no "Segmentos" tab, cannot create/edit/list inactive
//   segments through the API, still reads the active ones, and its dashboard
//   segment filter follows the manager's (de)activations.

const API = "/api/v0";

type RoleKey = "MANAGER" | "RELEASE_MANAGER" | "CHANNEL_MANAGER";

function creds(key: RoleKey) {
  const email = process.env[`E2E_${key}_EMAIL`];
  const password = process.env[`E2E_${key}_PASSWORD`];
  return email && password ? { email, password } : undefined;
}

async function login(api: APIRequestContext, key: RoleKey) {
  const response = await api.post(`${API}/auth/login`, { data: creds(key) });
  expect(response.ok(), `login ${key}: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

async function openAs(browser: Browser, token: string, path: string): Promise<Page> {
  const context = await browser.newContext();
  await context.addInitScript(
    (value) => window.localStorage.setItem("aria.auth.accessToken", value),
    token,
  );
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

type Segment = { id: string; code: string; name: string; active: boolean };

test.describe("Segmentos por rol", () => {
  test.skip(
    !creds("MANAGER") || !creds("CHANNEL_MANAGER"),
    "Define E2E_MANAGER_EMAIL/PASSWORD y E2E_CHANNEL_MANAGER_EMAIL/PASSWORD.",
  );

  test("API: solo el manager administra segmentos; todos leen los activos", async ({ request }) => {
    const managerToken = await login(request, "MANAGER");
    const cmToken = await login(request, "CHANNEL_MANAGER");
    const suffix = Date.now().toString(36);
    let createdId: string | undefined;
    try {
      const denied = await request.post(`${API}/library/channels`, {
        headers: bearer(cmToken),
        data: { code: `E2E-CM-${suffix}`, name: `E2E segmento CM ${suffix}` },
      });
      expect(denied.status(), "el channel manager no crea segmentos (16.4)").toBe(403);

      const created = await request.post(`${API}/library/channels`, {
        headers: bearer(managerToken),
        // Asking for an active segment is ignored: every new one starts inactive.
        data: { code: `E2E-SEG-${suffix}`, name: `E2E segmento ${suffix}`, active: true },
      });
      expect(created.status(), await created.text()).toBe(201);
      const segment = (await created.json()) as Segment;
      createdId = segment.id;
      expect(segment.active, "un segmento nuevo nace inactivo (16.3)").toBe(false);

      const cmAll = await request.get(`${API}/library/channels?active_only=false`, {
        headers: bearer(cmToken),
      });
      expect(cmAll.status(), "los inactivos son solo de admin (16.5)").toBe(403);
      const cmPatch = await request.patch(`${API}/library/channels/${segment.id}`, {
        headers: bearer(cmToken),
        data: { active: true },
      });
      expect(cmPatch.status()).toBe(403);
      const cmDelete = await request.delete(`${API}/library/channels/${segment.id}`, {
        headers: bearer(cmToken),
      });
      expect(cmDelete.status()).toBe(403);

      const activeForCm = async () => {
        const response = await request.get(`${API}/library/channels?active_only=true`, {
          headers: bearer(cmToken),
        });
        expect(response.ok(), await response.text()).toBeTruthy();
        return ((await response.json()) as Segment[]).map((s) => s.id);
      };
      expect(await activeForCm()).not.toContain(segment.id);
      await request.patch(`${API}/library/channels/${segment.id}`, {
        headers: bearer(managerToken),
        data: { active: true },
      });
      expect(await activeForCm()).toContain(segment.id);
    } finally {
      if (createdId) {
        await request.delete(`${API}/library/channels/${createdId}`, {
          headers: bearer(managerToken),
        });
      }
    }
  });

  test("API: el release manager también crea (inactivo) y activa segmentos", async ({
    request,
  }) => {
    test.skip(!creds("RELEASE_MANAGER"), "Define E2E_RELEASE_MANAGER_EMAIL/PASSWORD.");
    const rmToken = await login(request, "RELEASE_MANAGER");
    const suffix = Date.now().toString(36);
    let createdId: string | undefined;
    try {
      const created = await request.post(`${API}/library/channels`, {
        headers: bearer(rmToken),
        data: { code: `E2E-RM-${suffix}`, name: `E2E segmento RM ${suffix}` },
      });
      expect(created.status(), await created.text()).toBe(201);
      const segment = (await created.json()) as Segment;
      createdId = segment.id;
      expect(segment.active).toBe(false);
      const activated = await request.patch(`${API}/library/channels/${segment.id}`, {
        headers: bearer(rmToken),
        data: { active: true },
      });
      expect(activated.ok(), await activated.text()).toBeTruthy();
      expect(((await activated.json()) as Segment).active).toBe(true);
    } finally {
      if (createdId) {
        await request.delete(`${API}/library/channels/${createdId}`, { headers: bearer(rmToken) });
      }
    }
  });

  test("UI: el manager crea un segmento inactivo y lo (des)activa; el channel manager lo ve o deja de verlo y no tiene la pestaña", async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);
    const managerToken = await login(request, "MANAGER");
    const cmToken = await login(request, "CHANNEL_MANAGER");
    const name = `E2E segmento UI ${Date.now().toString(36)}`;
    let createdId: string | undefined;

    const manager = await openAs(browser, managerToken, "/biblioteca?tab=canales");
    const channelManager = await openAs(browser, cmToken, "/biblioteca");
    try {
      // Channel manager: the tab is gone (16.5).
      await expect(
        channelManager.getByRole("button", { name: "Base de conocimiento", exact: true }),
      ).toBeVisible();
      await expect(
        channelManager.getByRole("button", { name: "Segmentos", exact: true }),
      ).toHaveCount(0);
      await expect(channelManager.getByRole("button", { name: "Nuevo segmento" })).toHaveCount(0);

      // Manager: the old ?tab=canales link lands on the renamed tab (16.2).
      await expect(manager.getByRole("button", { name: "Segmentos", exact: true })).toBeVisible();
      await expect(manager.getByRole("button", { name: "Canales", exact: true })).toHaveCount(0);
      await manager.getByRole("button", { name: "Nuevo segmento" }).click();
      const drawer = manager.getByTestId("side-drawer");
      await expect(drawer.getByText("Nuevo segmento").first()).toBeVisible();
      await expect(drawer.getByTestId("segment-starts-inactive")).toBeVisible();
      await expect(drawer.getByRole("switch")).toHaveCount(0);
      await drawer.getByPlaceholder("Tarjetas").fill(name);
      const createdResponse = manager.waitForResponse(
        (r) => r.url().includes(`${API}/library/channels`) && r.request().method() === "POST",
      );
      await drawer.getByRole("button", { name: "Crear" }).click();
      const created = (await (await createdResponse).json()) as Segment;
      createdId = created.id;
      expect(created.active).toBe(false);

      const row = manager.getByRole("row").filter({ hasText: name });
      await expect(row.getByRole("button", { name: "Inactivo" })).toBeVisible();

      // Channel manager's dashboard segment filter only lists active segments.
      const segmentOptions = async () => {
        await channelManager.getByRole("link", { name: "Monitor del Agente" }).click();
        await channelManager.getByRole("link", { name: "Dashboard" }).click();
        const filter = channelManager.getByRole("combobox", { name: "Segmento" });
        await expect(filter).toBeVisible();
        await filter.click();
        const options = await channelManager.getByRole("option").allInnerTexts();
        await channelManager.keyboard.press("Escape");
        return options.map((o) => o.trim());
      };
      await channelManager.getByRole("link", { name: "Dashboard" }).click();
      expect(await segmentOptions()).not.toContain(name);

      // 16.6: activating it shows up in the channel manager's view...
      await row.getByRole("button", { name: "Inactivo" }).click();
      await expect(row.getByRole("button", { name: "Activo" })).toBeVisible();
      await expect.poll(segmentOptions, { timeout: 30_000 }).toContain(name);

      // ...and deactivating it makes it go away.
      await row.getByRole("button", { name: "Activo" }).click();
      await expect(row.getByRole("button", { name: "Inactivo" })).toBeVisible();
      await expect.poll(segmentOptions, { timeout: 30_000 }).not.toContain(name);
    } finally {
      if (createdId) {
        await request.delete(`${API}/library/channels/${createdId}`, {
          headers: bearer(managerToken),
        });
      }
      await manager.context().close();
      await channelManager.context().close();
    }
  });
});
