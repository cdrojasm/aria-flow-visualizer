import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

// PENDIENTES 19.8: "Listas negras y blancas" has one "Campo de comparación"
// per selected list. Real API through nginx; nothing is mocked.

test.setTimeout(120_000);

type ToolStep = Record<string, unknown> & {
  watchlist_compare_fields?: Record<string, string>;
};
type Segment = { order: number; agent: Record<string, ToolStep> };
type Configuration = {
  configuration_id: string;
  version: number;
  general: unknown;
  infra: unknown;
  test: unknown;
  segments: Record<string, Segment>;
};

async function login(api: APIRequestContext, email: string, password: string) {
  const response = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

test("configuración real: un campo de comparación por cada lista", async ({ page, request }) => {
  const email = process.env.E2E_CHANNEL_MANAGER_EMAIL;
  const password = process.env.E2E_CHANNEL_MANAGER_PASSWORD;
  test.skip(
    !email || !password,
    "Define E2E_CHANNEL_MANAGER_EMAIL y E2E_CHANNEL_MANAGER_PASSWORD.",
  );
  const token = await login(request, email!, password!);
  const headers = { Authorization: `Bearer ${token}` };
  const suffix = randomUUID().slice(0, 8);
  const lists: { id: string; name: string }[] = [];

  try {
    for (const label of ["Documentos", "Correos"]) {
      const name = `${label} E2E ${suffix}`;
      const response = await request.post("/api/v0/watchlists", {
        headers,
        data: { name, description: "e2e", list_type: "blacklist", elements: [] },
      });
      expect(response.status(), await response.text()).toBe(201);
      lists.push({ id: ((await response.json()) as { id: string }).id, name });
    }
    const ids = lists.map((list) => list.id);

    const activeResponse = await request.get("/api/v0/configurations/active", { headers });
    expect(activeResponse.ok(), await activeResponse.text()).toBeTruthy();
    const active = (await activeResponse.json()) as Configuration;
    const segments = structuredClone(active.segments);
    const firstSegment = Object.keys(segments).sort(
      (a, b) => segments[a].order - segments[b].order,
    )[0];
    const detector = segments[firstSegment].agent.detector;
    // Former shape: one field for every list; the API migrates it.
    delete detector.watchlist_compare_fields;
    Object.assign(detector, {
      watchlist_enabled: true,
      watchlist_ids: ids,
      watchlist_compare_field: "campo_anterior",
    });

    const name = `E2E campos por lista ${suffix}`;
    const seedResponse = await request.post("/api/v0/configurations", {
      headers,
      data: {
        name,
        description: "Configuración aislada para los campos de comparación por lista.",
        general: active.general,
        infra: active.infra,
        test: active.test,
        segments,
      },
    });
    expect(seedResponse.status(), await seedResponse.text()).toBe(201);
    const seed = (await seedResponse.json()) as Configuration;
    expect(seed.segments[firstSegment].agent.detector.watchlist_compare_fields).toEqual({
      [ids[0]]: "campo_anterior",
      [ids[1]]: "campo_anterior",
    });

    await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, value), {
      key: "aria.auth.accessToken",
      value: token,
    });
    await page.goto("/configuracion");
    await expect(page.getByRole("heading", { name: "Configuración del Agente" })).toBeVisible();
    const configPicker = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Configuraciones" }) })
      .getByRole("button", { name: "Configuración", exact: true })
      .locator("..");
    await configPicker.getByRole("button", { name: "Configuración", exact: true }).click();
    await configPicker.getByRole("button").filter({ hasText: name }).last().click();
    await page.getByRole("button", { name: /Crear nueva versión basada en/ }).click();
    await page.getByRole("button", { name: "Agente", exact: true }).click();
    await page.getByRole("button", { name: "Detector", exact: true }).click();

    const chosen: string[] = [];
    for (const [index, list] of lists.entries()) {
      const select = page.getByLabel(`Campo de comparación de ${list.name}`);
      await expect(select).toBeVisible();
      // Option 0 is "Sin campo asignado".
      await select.selectOption({ index: index + 1 });
      chosen.push(await select.inputValue());
    }
    expect(chosen[0]).not.toBe(chosen[1]);

    await page.getByRole("button", { name: "Crear versión", exact: true }).click();
    await page.getByRole("textbox", { name: "Escribe CONFIRMAR para guardar" }).fill("CONFIRMAR");
    await page.getByRole("button", { name: "Confirmar y guardar", exact: true }).click();
    await expect
      .poll(async () => {
        const response = await request.get(
          `/api/v0/configurations/${encodeURIComponent(seed.configuration_id)}`,
          { headers },
        );
        const versions = (await response.json()) as Configuration[];
        const latest = Math.max(...versions.map((entry) => entry.version));
        const detail = (await (
          await request.get(
            `/api/v0/configurations/${encodeURIComponent(seed.configuration_id)}/versions/${latest}`,
            { headers },
          )
        ).json()) as Configuration;
        return {
          latest,
          fields: detail.segments[firstSegment].agent.detector.watchlist_compare_fields,
        };
      })
      .toMatchObject({ fields: { [ids[0]]: chosen[0], [ids[1]]: chosen[1] } });
  } finally {
    for (const list of lists) {
      await request.delete(`/api/v0/watchlists/${list.id}`, { headers });
    }
  }
});
