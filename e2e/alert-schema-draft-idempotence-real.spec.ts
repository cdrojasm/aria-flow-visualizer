import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Real API, no mocks: editing a schema that already has several versions
// (17.2/16.9), field and mapping idempotence and fields without a location
// (17.8). Needs the e2e-seed baseline (an active schema plus a proposed
// candidate, i.e. more than one version).
test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

type Auth = { access_token: string };
type SchemaField = {
  id: string;
  data_source: string;
  field: string;
  field_name: string;
  field_ds_loc: string;
  is_alert: boolean;
  is_history: boolean;
  is_label: boolean;
  is_mandatory: boolean;
};
type SchemaVersion = {
  version: number;
  status: string;
  based_on_version: number | null;
  fields: SchemaField[];
  field_roles: Record<string, string>;
};

const credentials = () => ({
  email: process.env.E2E_MANAGER_EMAIL,
  password: process.env.E2E_MANAGER_PASSWORD,
});

async function login(api: APIRequestContext): Promise<Auth> {
  const { email, password } = credentials();
  const response = await api.post("/api/v0/auth/login", { data: { email, password } });
  expect(response.ok(), `manager login: ${await response.text()}`).toBeTruthy();
  return response.json() as Promise<Auth>;
}

async function getJson<T>(api: APIRequestContext, token: string, path: string): Promise<T> {
  const response = await api.get(path, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.ok(), `${path}: ${await response.text()}`).toBeTruthy();
  return response.json() as Promise<T>;
}

function postDraft(api: APIRequestContext, token: string, data: unknown) {
  return api.post("/api/v0/alert-schema/drafts", {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
}

async function useToken(page: Page, token: string) {
  await page.addInitScript((value) => localStorage.setItem("aria.auth.accessToken", value), token);
}

/** A free field (no essential role, not a label/history) to edit in the UI. */
function freeField(active: SchemaVersion): SchemaField {
  const roleIds = new Set(Object.values(active.field_roles));
  const candidate = active.fields.find(
    (item) =>
      !roleIds.has(item.id) &&
      item.is_alert &&
      !item.is_label &&
      !item.is_history &&
      item.data_source !== "aria",
  );
  expect(candidate, "el esquema activo necesita un campo libre de la alerta").toBeTruthy();
  return candidate!;
}

async function openSchemaFields(page: Page) {
  await page.goto("/configuracion");
  await page.getByRole("button", { name: "Esquema" }).click();
  await expect(page.getByTestId("schema-status-band")).toBeVisible();
  await page.getByTestId("schema-primary-action").click();
  await expect(page.getByTestId("schema-status-band")).toContainText("Borrador");
  await page.getByRole("button", { name: "Campos", exact: true }).click();
}

/** Drafts cannot be deleted: propose and reject the ones a test created. */
async function retireDraft(api: APIRequestContext, token: string, version: number) {
  const headers = { Authorization: `Bearer ${token}` };
  const proposed = await api.post(`/api/v0/alert-schema/versions/${version}/propose`, {
    headers,
  });
  if (!proposed.ok()) return;
  await api.post(`/api/v0/alert-schema/versions/${version}/reject`, { headers });
}

test.beforeEach(() => {
  test.skip(
    !credentials().email || !credentials().password,
    "Define E2E_MANAGER_EMAIL y E2E_MANAGER_PASSWORD.",
  );
});

test("API/UI real: editar el esquema activo con varias versiones crea un borrador basado en la activa", async ({
  page,
  request,
}) => {
  const auth = await login(request);
  const active = await getJson<SchemaVersion>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/active",
  );
  const before = await getJson<SchemaVersion[]>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/versions",
  );
  expect(before.length, "el seed deja más de una versión del esquema").toBeGreaterThan(1);
  const target = freeField(active);

  await useToken(page, auth.access_token);
  await openSchemaFields(page);
  await expect(
    page.getByText(new RegExp(`Vista: borrador nuevo · Base: v${active.version}`)),
  ).toBeVisible();
  const marker = ` e2e-${Date.now()}`;
  await page
    .getByRole("textbox", { name: `Nombre ${target.id}` })
    .fill(`${target.field_name}${marker}`);
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByTestId("schema-action-error")).toHaveCount(0);
  await expect(page.getByTestId("schema-primary-action")).toHaveText(/Proponer/);

  const after = await getJson<SchemaVersion[]>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/versions",
  );
  const draft = after.find(
    (item) =>
      item.status === "draft" &&
      item.fields.some((field) => field.field_name === `${target.field_name}${marker}`),
  );
  expect(draft, "el borrador guardado existe").toBeTruthy();
  expect(draft!.based_on_version).toBe(active.version);
  expect(draft!.version).toBeGreaterThan(Math.max(...before.map((item) => item.version)));
  // The active version is untouched.
  const stillActive = await getJson<SchemaVersion>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/active",
  );
  expect(stillActive.version).toBe(active.version);
  expect(stillActive.status).toBe("active");

  // A saved draft that fell behind the active version offers a restart.
  const staleBase = before
    .filter((item) => item.version !== active.version && item.status !== "draft")
    .map((item) => item.version)[0];
  if (staleBase !== undefined) {
    const stale = await postDraft(request, auth.access_token, {
      fields: active.fields,
      field_roles: active.field_roles,
      based_on_version: staleBase,
    });
    expect(stale.status()).toBe(409);
    expect((await stale.json()).detail).toContain("versión desactualizada");
  }

  await retireDraft(request, auth.access_token, draft!.version);
});

test("API real: el borrador no se puede basar en una versión desactualizada ni sobrescribir la activa", async ({
  request,
}) => {
  const auth = await login(request);
  const active = await getJson<SchemaVersion>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/active",
  );
  const overwrite = await postDraft(request, auth.access_token, {
    version: active.version,
    fields: active.fields,
    field_roles: active.field_roles,
    based_on_version: active.version,
  });
  expect(overwrite.status()).toBe(409);
  expect((await overwrite.json()).detail).toContain("no es un borrador");

  if (active.based_on_version !== null) {
    // The old editor sent the active's own base: now a clear Spanish 409.
    const stale = await postDraft(request, auth.access_token, {
      fields: active.fields,
      field_roles: active.field_roles,
      based_on_version: active.based_on_version,
    });
    expect(stale.status()).toBe(409);
    expect((await stale.json()).detail).toMatch(/versión desactualizada.*Recárgalo/);
  }
});

test("API real: rechaza campos y mapeos duplicados y campos sin ubicación", async ({ request }) => {
  const auth = await login(request);
  const active = await getJson<SchemaVersion>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/active",
  );
  const target = freeField(active);
  const draft = (fields: SchemaField[]) =>
    postDraft(request, auth.access_token, {
      fields,
      field_roles: active.field_roles,
      based_on_version: active.version,
    });

  const duplicateName = await draft([
    ...active.fields,
    {
      ...target,
      id: `${target.id}-dup`,
      field: ` ${target.field.toUpperCase()} `,
      field_ds_loc: "e2e.otra.ruta",
    },
  ]);
  expect(duplicateName.status()).toBe(422);
  expect((await duplicateName.json()).detail).toContain("está duplicado");

  const duplicateMapping = await draft([...active.fields, { ...target, id: `${target.id}-map` }]);
  expect(duplicateMapping.status()).toBe(422);
  expect((await duplicateMapping.json()).detail).toContain("mapeo");

  const noLocation = await draft([
    ...active.fields,
    { ...target, id: "e2e-sin-ubicacion", field: "e2e_sin_ubicacion", field_ds_loc: "  " },
  ]);
  expect(noLocation.status()).toBe(422);
  expect((await noLocation.json()).detail).toContain("no tiene ubicación");

  // The same source may feed a second destination field.
  const sameSource = await draft([
    ...active.fields,
    { ...target, id: "e2e-misma-fuente", field: `e2e_copia_${Date.now()}` },
  ]);
  expect(sameSource.status(), await sameSource.text()).toBe(201);
  await retireDraft(request, auth.access_token, (await sameSource.json()).version);
});

test("UI real: el editor bloquea campos duplicados y sin ubicación antes de guardar", async ({
  page,
  request,
}) => {
  const auth = await login(request);
  const active = await getJson<SchemaVersion>(
    request,
    auth.access_token,
    "/api/v0/alert-schema/active",
  );
  const target = freeField(active);
  const other = active.fields.find(
    (item) => item.id !== target.id && item.is_alert && !item.is_history && !item.is_label,
  )!;

  await useToken(page, auth.access_token);
  await openSchemaFields(page);
  const name = page.getByRole("textbox", { name: `Campo ${target.id}` });
  await name.fill(` ${other.field.toUpperCase()} `);
  await expect(page.getByTestId("schema-validation-errors")).toContainText("Campo duplicado");
  await expect(page.getByRole("button", { name: "Guardar borrador" })).toBeDisabled();
  await name.fill(target.field);
  await expect(page.getByTestId("schema-validation-errors")).toHaveCount(0);

  await page.getByRole("button", { name: `Detalles ${target.id}` }).click();
  await page.getByTestId("side-drawer").getByLabel(`Ubicación ${target.id}`).fill("");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("schema-validation-errors")).toContainText("falta la ubicación");
  await expect(page.getByRole("button", { name: "Guardar borrador" })).toBeDisabled();
});
