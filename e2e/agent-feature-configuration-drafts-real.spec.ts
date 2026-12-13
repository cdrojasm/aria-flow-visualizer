import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { captureTurn } from "./agent-chat-helpers";

// Real E2E (nginx + API + LLM): the assistant drafts XGBoost features and
// configuration changes after reading ARIA objects with its read-only tools,
// and a person confirms them item by item from the drawer.
test.setTimeout(600_000);

let api: APIRequestContext | undefined;
let channelToken = "";
let managerToken = "";
let watchlistId = "";
const templateIds: string[] = [];
let originalTraffic: number | undefined;
const blacklistName = `E2E fraude confirmado ${randomUUID().slice(0, 6)}`;

async function checked(response: Awaited<ReturnType<APIRequestContext["get"]>>, label: string) {
  expect(response.ok(), `${label}: ${response.status()} ${await response.text()}`).toBeTruthy();
  return response.json();
}

function bootstrapToken() {
  if (process.env.E2E_BOOTSTRAP_TOKEN) return process.env.E2E_BOOTSTRAP_TOKEN;
  const project = process.env.LOCAL_DOCKER_PROJECT ?? "aria-local";
  const containerId = execFileSync(
    "docker",
    ["compose", "-p", project, "-f", "deploy/local/docker/docker-compose.yml", "ps", "-q", "api"],
    { cwd: resolve(process.cwd(), "../backend"), encoding: "utf8" },
  ).trim();
  const env: string[] = JSON.parse(
    execFileSync("docker", ["inspect", containerId], { encoding: "utf8" }),
  )[0].Config.Env;
  return (
    env
      .find((v) => v.startsWith("AUTH_BOOTSTRAP_TOKEN="))
      ?.split("=")
      .slice(1)
      .join("=") ?? ""
  );
}

async function createUser(role: string) {
  const email = `e2e-agent-${role}-${randomUUID()}@aria.test`;
  const password = `Aria-${randomUUID()}-Aa9!`;
  const created = await api!.post("/api/v0/auth/users", {
    headers: { "X-Bootstrap-Token": bootstrapToken() },
    data: { email, password, name: `E2E ${role}`, role },
  });
  expect(created.status(), `crear usuario ${role}: ${await created.text()}`).toBe(201);
  const session = await checked(
    await api!.post("/api/v0/auth/login", { data: { email, password } }),
    `login ${role}`,
  );
  return session.access_token as string;
}

async function chatAndDraft(
  page: Page,
  token: string,
  route: string,
  prompt: string,
  kind: string,
) {
  await page.addInitScript((accessToken) => {
    localStorage.setItem("aria.auth.accessToken", accessToken);
  }, token);
  await page.goto(route);
  await page.getByRole("button", { name: "Abrir asistente ARIA" }).click();
  await page.getByRole("button", { name: "Nueva", exact: true }).click();
  await page.getByLabel("Mensaje para ARIA").fill(prompt);
  const draftResponse = page.waitForResponse(
    (r) => /\/(feature|configuration)-drafts$/.test(new URL(r.url()).pathname),
    { timeout: 300_000 },
  );
  const { response } = await captureTurn(page, () =>
    page.getByRole("button", { name: "Enviar" }).click(),
  );
  expect(response.ok(), `enviar mensaje: ${response.status()}`).toBeTruthy();
  // A message with creation wording is drafted by the panel on its own; any
  // other request gets a button that the person presses once ARIA has answered.
  const draftButton = page
    .getByRole("button", { name: `Crear borrador de ${kind} desde este mensaje` })
    .last();
  const started = await Promise.race([
    draftResponse.then(() => "auto" as const),
    draftButton
      .waitFor({ state: "visible", timeout: 240_000 })
      .then(() => "button" as const)
      .catch(() => "none" as const),
  ]);
  expect(started, "el asistente no ofreció ni creó el borrador").not.toBe("none");
  if (started === "button") await draftButton.click();
  return checked(await draftResponse, `generar borrador de ${kind}`);
}

test.beforeAll(async ({ playwright }) => {
  test.setTimeout(180_000);
  api = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost",
  });
  channelToken = await createUser("channel_manager");
  managerToken = await createUser("manager");
  const auth = { headers: { Authorization: `Bearer ${channelToken}` } };
  const watchlist = await checked(
    await api.post("/api/v0/watchlists", {
      ...auth,
      data: {
        name: blacklistName,
        description: "Blacklist temporal del E2E de features del agente.",
        list_type: "blacklist",
        elements: ["CLIENTE-E2E-1"],
      },
    }),
    "crear blacklist fixture",
  );
  watchlistId = watchlist.id;
  const settings = await checked(
    await api.get("/api/v0/operational-settings", {
      headers: { Authorization: `Bearer ${managerToken}` },
    }),
    "leer operación",
  );
  originalTraffic = settings.agent_traffic_pct;
});

test.afterAll(async () => {
  if (!api) return;
  const channel = { headers: { Authorization: `Bearer ${channelToken}` } };
  for (const id of templateIds)
    await api
      .delete(`/api/v0/models/feature-templates/${encodeURIComponent(id)}`, channel)
      .catch(() => undefined);
  if (watchlistId)
    await api
      .delete(`/api/v0/watchlists/${encodeURIComponent(watchlistId)}`, channel)
      .catch(() => undefined);
  if (originalTraffic !== undefined) {
    const manager = { headers: { Authorization: `Bearer ${managerToken}` } };
    const current = await api.get("/api/v0/operational-settings", manager).then((r) => r.json());
    await api
      .put("/api/v0/operational-settings", {
        ...manager,
        data: { settings: { ...current, agent_traffic_pct: originalTraffic }, changed_by: "e2e" },
      })
      .catch(() => undefined);
  }
});

test("el agente consulta objetos de ARIA y propone varias features que se confirman una a una", async ({
  page,
}) => {
  const draft = await chatAndDraft(
    page,
    channelToken,
    "/modelos",
    `Propón features para XGBoost: monto de la transacción en escala logarítmica, si el cliente ` +
      `está en la blacklist "${blacklistName}" al momento del evento y cuántas reglas disparadas trae la alerta.`,
    "features del modelo",
  );
  const items = draft.content.items as {
    item_id: string;
    verification_status: string;
    draft: { definition: unknown };
  }[];
  expect(items.length).toBeGreaterThanOrEqual(2);
  // Schema and active watchlists are always in its context; tools are extra.
  expect(Array.isArray(draft.content.tools_used)).toBeTruthy();
  expect(JSON.stringify(items.map((i) => i.draft.definition))).toContain(watchlistId);

  const drawer = page.getByTestId("multi-item-draft");
  await expect(drawer.getByTestId("draft-item")).toHaveCount(items.length);
  const valid = items.filter((i) => i.verification_status === "PASS").length;
  expect(valid).toBeGreaterThan(0);
  const confirms = page.waitForResponse(
    (r) => r.url().includes("/feature-drafts/") && r.url().endsWith("/confirm"),
  );
  await page.getByTestId("confirm-all-valid").click();
  await checked(await confirms, "confirmar feature");
  await expect(drawer.getByText("Confirmada", { exact: true })).toHaveCount(valid, {
    timeout: 60_000,
  });

  const templates = await checked(
    await api!.get("/api/v0/models/feature-templates", {
      headers: { Authorization: `Bearer ${channelToken}` },
    }),
    "listar plantillas",
  );
  // A confirmed feature is saved as a template named after the feature.
  const validNames = new Set(
    items
      .filter((i) => i.verification_status === "PASS")
      .map((i) => (i.draft as { name?: string }).name),
  );
  const mine = (templates as { id: string; name: string }[]).filter((t) => validNames.has(t.name));
  templateIds.push(...mine.map((t) => t.id));
  expect(mine).toHaveLength(valid);
});

test("el agente propone un cambio de operación que solo se aplica con doble confirmación", async ({
  page,
}) => {
  const target = originalTraffic === 90 ? 85 : 90;
  const draft = await chatAndDraft(
    page,
    managerToken,
    "/configuracion",
    `Ajusta el porcentaje de tráfico del agente (agent_traffic_pct) a ${target}.`,
    "cambios de configuración",
  );
  const operation = (
    draft.content.items as {
      target: string;
      draft: { changes: { path: string; value: unknown }[] };
    }[]
  ).find((i) => i.target === "operation");
  expect(operation?.draft.changes).toEqual(
    expect.arrayContaining([expect.objectContaining({ path: "agent_traffic_pct", value: target })]),
  );
  const item = page.getByTestId("draft-item").filter({ hasText: "Operación" });
  await item.getByRole("button", { name: "Confirmar" }).click();
  const applied = page.waitForResponse(
    (r) => r.url().includes("/configuration-drafts/") && r.url().endsWith("/confirm"),
  );
  await item.getByRole("button", { name: "Sí, aplicar ahora" }).click();
  await checked(await applied, "aplicar cambio de operación");
  const settings = await checked(
    await api!.get("/api/v0/operational-settings", {
      headers: { Authorization: `Bearer ${managerToken}` },
    }),
    "leer operación",
  );
  expect(settings.agent_traffic_pct).toBe(target);
});
