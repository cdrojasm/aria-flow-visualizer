import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// PENDIENTES 16.1 - natural-key uniqueness of the tables in Biblioteca, on
// the real stack (no API mocking). For channels, watchlists and an event
// catalog: an equivalent name (case, accents, padding) is rejected with a
// 409 that the form shows inline on the name field, nothing is created, and
// a fresh name still saves. Every record uses a random suffix and is
// deleted through the API at the end.

const baseURL = process.env.ARIA_E2E_BASE_URL ?? "http://localhost";
const email = process.env.E2E_MANAGER_EMAIL;
const password = process.env.E2E_MANAGER_PASSWORD;

test.skip(!email || !password, "E2E_MANAGER_EMAIL/PASSWORD are required");

const suffix = () => Math.random().toString(36).slice(2, 8);

async function login(request: APIRequestContext): Promise<string> {
  const response = await request.post(`${baseURL}/api/v0/auth/login`, {
    data: { email, password },
  });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return ((await response.json()) as { access_token: string }).access_token;
}

async function openBiblioteca(page: Page, token: string, tab: RegExp) {
  await page.addInitScript((value) => localStorage.setItem("aria.auth.accessToken", value), token);
  await page.goto(`${baseURL}/biblioteca`);
  await page.getByRole("button", { name: tab }).first().click();
}

function api(request: APIRequestContext, token: string) {
  const headers = { Authorization: `Bearer ${token}` };
  return {
    post: (path: string, data: unknown) =>
      request.post(`${baseURL}/api/v0${path}`, { headers, data }),
    get: (path: string) => request.get(`${baseURL}/api/v0${path}`, { headers }),
    delete: (path: string) => request.delete(`${baseURL}/api/v0${path}`, { headers }),
  };
}

test("canales: un nombre equivalente se rechaza en línea y no se crea", async ({
  page,
  request,
}) => {
  const token = await login(request);
  const client = api(request, token);
  const name = `Tarjeta Débito E2E ${suffix()}`;
  const created = await client.post("/library/channels", { code: `e2e_${suffix()}`, name });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  try {
    // API contract: 409 with the field and a Spanish message naming the value.
    const duplicate = await client.post("/library/channels", {
      code: `e2e_${suffix()}`,
      name: `  ${name.toUpperCase().replace("É", "E")} `,
    });
    expect(duplicate.status()).toBe(409);
    const body = (await duplicate.json()) as { code: string; field: string; detail: string };
    expect(body.code).toBe("duplicate_value");
    expect(body.field).toBe("name");
    expect(body.detail).toMatch(/^Ya existe .* "TARJETA DEBITO E2E/);

    await openBiblioteca(page, token, /^(Canales|Segmentos)$/);
    await page.getByRole("button", { name: /Nuevo (canal|segmento)/i }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByPlaceholder("Tarjetas").fill(name.toLowerCase());
    await drawer.getByRole("button", { name: "Crear" }).click();
    await expect(drawer.getByTestId("field-error")).toHaveText(/^Ya existe .*tarjeta débito e2e/i);
    await expect(drawer).toBeVisible();

    const rows = (await (await client.get("/library/channels")).json()) as { name: string }[];
    expect(rows.filter((row) => row.name.toLowerCase() === name.toLowerCase())).toHaveLength(1);

    // A fresh name saves and closes the drawer.
    const fresh = `Canal E2E ${suffix()}`;
    await drawer.getByPlaceholder("Tarjetas").fill(fresh);
    await drawer.getByRole("button", { name: "Crear" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByText(fresh)).toBeVisible();
    const all = (await (await client.get("/library/channels")).json()) as {
      id: string;
      name: string;
    }[];
    for (const row of all.filter((row) => row.name === fresh)) {
      await client.delete(`/library/channels/${row.id}`);
    }
  } finally {
    await client.delete(`/library/channels/${id}`);
  }
});

test("listas: el nombre es único por tipo de lista", async ({ page, request }) => {
  const token = await login(request);
  const client = api(request, token);
  const name = `Cuentas mula E2E ${suffix()}`;
  const created = await client.post("/watchlists", {
    name,
    description: "e2e",
    list_type: "blacklist",
    elements: [],
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  try {
    await openBiblioteca(page, token, /^Listas negras\/blancas$/);
    await page.getByRole("button", { name: "Nueva lista" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByPlaceholder("Cuentas mula conocidas").fill(name.toUpperCase());
    // La descripción es obligatoria: sin ella "Crear" sigue deshabilitado.
    await drawer.locator("textarea:not([placeholder])").fill("e2e duplicada");
    await drawer.getByRole("button", { name: "Crear" }).click();
    await expect(drawer.getByTestId("field-error")).toHaveText(
      /^Ya existe una lista con el nombre/,
    );

    // Editing the existing list without renaming it still works.
    const edited = await request.patch(`${baseURL}/api/v0/watchlists/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { name: name.toLowerCase(), description: "editada" },
    });
    expect(edited.status(), await edited.text()).toBe(200);
  } finally {
    await client.delete(`/watchlists/${id}`);
  }
});

test("catálogos de eventos: un valor repetido se marca en el campo", async ({ page, request }) => {
  const token = await login(request);
  const client = api(request, token);
  const value = `Login E2E ${suffix()}`;
  const created = await client.post("/tag-catalog", { category: "event_type", value });
  expect(created.status(), await created.text()).toBe(201);
  const tag = (await created.json()) as { id: string; category: string };

  try {
    await openBiblioteca(page, token, /^Catálogos de eventos$/);
    await page
      .getByRole("button", { name: /Tipo de evento/i })
      .first()
      .click();
    await page.getByRole("button", { name: "Nuevo valor" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("textbox").fill(`  ${value.toLowerCase()}  `);
    await drawer.getByRole("button", { name: "Agregar valor" }).click();
    await expect(drawer.getByTestId("field-error")).toHaveText(
      /^Ya existe una etiqueta con el valor/,
    );
  } finally {
    await client.delete(`/tag-catalog/${tag.category}/${tag.id}`);
  }
});
