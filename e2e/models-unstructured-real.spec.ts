import { expect, test } from "@playwright/test";

// Real stack through nginx: a dataset with a JSON column and a free-text column
// is analysed by the backend (column_profiles) and the training wizard warns
// about those columns as soon as the dataset is chosen.
test.setTimeout(120_000);

const email = process.env.E2E_DATA_ANALYST_EMAIL ?? "";
const password = process.env.E2E_DATA_ANALYST_PASSWORD ?? "";
const dataset = process.env.E2E_UNSTRUCTURED_DATASET ?? "";

test("el asistente avisa de columnas JSON y de texto libre del dataset", async ({
  page,
  request,
}) => {
  test.skip(!email || !password || !dataset, "Faltan credenciales o dataset de prueba");
  const login = await request.post("/api/v0/auth/login", { data: { email, password } });
  expect(login.ok(), await login.text()).toBeTruthy();
  const token = (await login.json()).access_token as string;

  const summary = await request.get(`/api/v0/datasets/${encodeURIComponent(dataset)}/summary`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const profiles = (await summary.json()).column_profiles as Record<string, { kind: string }>;
  expect(profiles.transacciones_json.kind).toBe("json");
  expect(profiles.notas.kind).toBe("text");
  expect(profiles.channel.kind).toBe("structured");

  await page.addInitScript((accessToken) => {
    localStorage.setItem("aria.auth.accessToken", accessToken);
  }, token);
  await page.goto("/modelos");
  await page.getByRole("button", { name: "Nuevo modelo" }).click();
  await page
    .getByRole("combobox")
    .filter({ hasText: "Selecciona un dataset" })
    .selectOption(dataset);
  const notice = page.getByTestId("dataset-unstructured");
  await expect(notice).toContainText("2 columnas no estructuradas");
  await expect(notice).toContainText("transacciones_json · JSON");
  await expect(notice).toContainText("notas · texto libre");
  await expect(notice).not.toContainText("channel");
});
