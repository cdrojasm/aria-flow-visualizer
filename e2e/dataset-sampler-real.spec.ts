import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Per-dataset mature sampler through the real UI/API (nginx, same-origin
// /api). Biblioteca -> Datasets -> "Muestreo" opens the drawer; one config is
// applied to two datasets, previewed, saved, run by the data worker and
// checked back through the API.

type Auth = { access_token: string };
type FieldOption = { field: string };
type Options = {
  strata_fields: string[];
  schema_configuration: {
    initial_mark_fields: FieldOption[];
    initial_marking_date_fields: FieldOption[];
    target_fields: FieldOption[];
    marking_date_fields: FieldOption[];
  };
};
type SamplerConfig = {
  dataset_name: string;
  configured: boolean;
  enabled: boolean;
  strata: string[];
  mapping: { target_field: string } | null;
  last_run: { snapshot_id: string | null; dataset_refs: Record<string, string> } | null;
};

const MATURE_ALERTS = 12;

async function login(api: APIRequestContext) {
  const response = await api.post("/api/v0/auth/login", {
    data: {
      email: process.env.E2E_MANAGER_EMAIL,
      password: process.env.E2E_MANAGER_PASSWORD,
    },
  });
  expect(response.ok(), `login API: ${await response.text()}`).toBeTruthy();
  return (await response.json()) as Auth;
}

async function authenticatePage(page: Page, token: string) {
  await page.addInitScript((value) => localStorage.setItem("aria.auth.accessToken", value), token);
}

async function chooseOption(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test("muestreador por dataset: configurar, aplicar a varios, vista previa, ejecutar", async ({
  page,
  request,
}) => {
  test.setTimeout(900_000);
  test.skip(
    !process.env.E2E_MANAGER_EMAIL || !process.env.E2E_MANAGER_PASSWORD,
    "Define E2E_MANAGER_EMAIL y E2E_MANAGER_PASSWORD.",
  );
  const token = (await login(request)).access_token;
  const headers = { Authorization: `Bearer ${token}` };
  const stamp = Date.now();
  const first = `e2e-sampler-${stamp}-a`;
  const second = `e2e-sampler-${stamp}-b`;

  const optionsResponse = await request.get("/api/v0/datasets/sampler-options", { headers });
  expect(optionsResponse.ok(), `opciones: ${await optionsResponse.text()}`).toBeTruthy();
  const options = (await optionsResponse.json()) as Options;
  const schema = options.schema_configuration;
  const initialMark = schema.initial_mark_fields[0]?.field;
  const initialDate = schema.initial_marking_date_fields[0]?.field;
  const target = schema.target_fields[0]?.field;
  const markingDate = schema.marking_date_fields.find((o) => o.field !== initialDate)?.field;
  const stratum = options.strata_fields[0];
  test.skip(
    !stratum || !initialMark || !initialDate || !target || !markingDate,
    "El esquema E2E no expone campos de estrato, marcas, etiqueta y fechas.",
  );

  const operationalResponse = await request.get("/api/v0/operational-settings", { headers });
  expect(operationalResponse.ok()).toBeTruthy();
  const originalOperational = (await operationalResponse.json()) as Record<string, unknown>;
  const createdSampleDatasets: string[] = [];

  try {
    for (const name of [first, second]) {
      const created = await request.post("/api/v0/datasets/empty", {
        headers,
        data: { name, fields: ["a"] },
      });
      expect(created.ok(), `crear ${name}: ${await created.text()}`).toBeTruthy();
    }
    // Mature alerts right away (maturing_days=0) so the run has a population.
    const operational = await request.put("/api/v0/operational-settings", {
      headers,
      data: { settings: { ...originalOperational, maturing_days: 0 } },
    });
    expect(operational.ok(), `maturing_days=0: ${await operational.text()}`).toBeTruthy();
    for (let index = 0; index < MATURE_ALERTS; index += 1) {
      const alert = await request.post("/api/v0/alerts/test", {
        headers,
        data: {
          event: {
            eventid: crypto.randomUUID(),
            eventtype: "transferencia",
            customerid: `e2e-${crypto.randomUUID()}`,
            channel: "web",
            amount_value: 120000,
            fecha_transaccion: new Date().toISOString(),
            [initialMark!]: "risk-suspected",
            [initialDate!]: new Date().toISOString(),
            [target!]: index % 2 ? "Fraude" : "No fraude",
            [markingDate!]: new Date().toISOString(),
            integrationpoint: "PSE",
            transactionid: crypto.randomUUID(),
            triggered_rules: "DATASET_SAMPLER_E2E",
          },
        },
      });
      expect(alert.status(), `alert intake: ${await alert.text()}`).toBe(202);
      const { alert_id } = (await alert.json()) as { alert_id: string };
      const review = await request.post(`/api/v0/alerts/${alert_id}/fraud-review`, {
        headers,
        data: { fraud_label: index % 2 ? "fraud" : "no_fraud", note: "dataset sampler E2E" },
      });
      expect(review.ok(), `fraud review: ${await review.text()}`).toBeTruthy();
    }

    await authenticatePage(page, token);
    await page.goto("/biblioteca");
    await page.getByRole("button", { name: "Datasets", exact: true }).first().click();
    await page.getByRole("textbox", { name: "Buscar en la tabla" }).fill(first);
    const row = page.getByRole("row").filter({ hasText: first });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Muestreo" }).click();

    const drawer = page.getByRole("dialog").filter({ hasText: "Muestreador del dataset" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByText("sin configuración guardada")).toBeVisible();

    await drawer.getByLabel(`Estrato ${stratum}`, { exact: true }).check();
    await drawer.getByLabel("Mínimo por estrato").fill(String(1_000 + (stamp % 900_000)));
    await drawer.getByLabel("Muestreo activo").click();
    await drawer.getByLabel("Mapeo propio").click();
    await chooseOption(page, "Marca inicial", initialMark!);
    await chooseOption(page, "Fecha de marca inicial", initialDate!);
    await chooseOption(page, "Etiqueta vigente (objetivo)", target!);
    await chooseOption(page, "Fecha de última marcación", markingDate!);
    await drawer.getByRole("button", { name: "Agregar valor" }).click();
    await drawer.getByLabel("Valor de etiqueta 1").fill("Fraude");
    await chooseOption(page, "Clase de etiqueta 1", "fraud");
    await drawer.getByRole("button", { name: "Agregar valor" }).click();
    await drawer.getByLabel("Valor de etiqueta 2").fill("No fraude");
    await chooseOption(page, "Clase de etiqueta 2", "no_fraud");
    await drawer.getByLabel(`Aplicar a ${second}`).check();

    await drawer.getByRole("button", { name: "Calcular vista previa" }).click();
    await expect(drawer.getByText("Alertas elegibles")).toBeVisible({ timeout: 60_000 });
    await expect(drawer.getByText("Tamaño estimado")).toBeVisible();

    await drawer.getByRole("button", { name: "Guardar en 2 datasets" }).click();
    await expect(drawer.getByText(/guardada en 2 datasets/i)).toBeVisible();

    for (const name of [first, second]) {
      const saved = await request.get(`/api/v0/datasets/${name}/sampler`, { headers });
      expect(saved.ok(), `config ${name}: ${await saved.text()}`).toBeTruthy();
      const config = (await saved.json()) as SamplerConfig;
      expect(config).toMatchObject({ configured: true, enabled: true, strata: [stratum] });
      expect(config.mapping?.target_field).toBe(target);
    }

    // Pause from the UI, then reactivate and run now.
    await drawer.getByLabel("Muestreo activo").click();
    await drawer.getByRole("button", { name: "Guardar en 2 datasets" }).click();
    await expect
      .poll(async () => {
        const response = await request.get(`/api/v0/datasets/${first}/sampler`, { headers });
        return ((await response.json()) as SamplerConfig).enabled;
      })
      .toBe(false);
    await drawer.getByLabel("Muestreo activo").click();
    await drawer.getByRole("button", { name: "Guardar en 2 datasets" }).click();
    await expect(drawer.getByRole("button", { name: "Ejecutar ahora" })).toBeEnabled();
    await drawer.getByRole("button", { name: "Ejecutar ahora" }).click();

    await expect
      .poll(
        async () => {
          const response = await request.get(`/api/v0/datasets/${first}/sampler`, { headers });
          const config = (await response.json()) as SamplerConfig;
          return config.last_run?.snapshot_id ?? null;
        },
        { timeout: 600_000, intervals: [2_000, 5_000] },
      )
      .not.toBeNull();
    const ran = (await (
      await request.get(`/api/v0/datasets/${first}/sampler`, { headers })
    ).json()) as SamplerConfig;
    createdSampleDatasets.push(...Object.values(ran.last_run!.dataset_refs));
    expect(ran.last_run!.dataset_refs.all).toContain(`${first}-sample-`);
    // The second dataset has not run: its last run stays empty.
    const other = (await (
      await request.get(`/api/v0/datasets/${second}/sampler`, { headers })
    ).json()) as SamplerConfig;
    expect(other.last_run).toBeNull();
    await expect(drawer.getByText(/Última ejecución:/)).toBeVisible({ timeout: 30_000 });

    // Roles outside the sampler audience are refused.
    const anonymous = await request.get("/api/v0/datasets/sampler-configs");
    expect([401, 403]).toContain(anonymous.status());

    await drawer.getByRole("button", { name: "Quitar configuración" }).click();
    await expect
      .poll(async () => {
        const response = await request.get(`/api/v0/datasets/${first}/sampler`, { headers });
        return ((await response.json()) as SamplerConfig).configured;
      })
      .toBe(false);
  } finally {
    await request.put("/api/v0/operational-settings", {
      headers,
      data: { settings: originalOperational },
    });
    for (const name of [first, second]) {
      await request.delete(`/api/v0/datasets/${name}/sampler`, { headers });
      await request.delete(`/api/v0/datasets/${name}`, { headers });
    }
    for (const name of createdSampleDatasets) {
      await request.delete(`/api/v0/datasets/${name}`, { headers });
    }
  }
});
