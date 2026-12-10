import { defineConfig, devices } from "@playwright/test";

const requestedWorkers = Number(process.env.E2E_PLAYWRIGHT_WORKERS ?? 1);
const workers = Number.isInteger(requestedWorkers) && requestedWorkers > 0 ? requestedWorkers : 1;
const ignoreHttpsErrors = process.env.E2E_IGNORE_HTTPS_ERRORS === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  // Default to serial until a selected set is known to have isolated state.
  // Independent spec files can opt into concurrency via E2E_PLAYWRIGHT_WORKERS.
  workers,
  use: {
    // Without these a missing control is awaited until the whole test times out
    // (10 minutes in the long flows). Slow model work sets its own timeouts.
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    // Real E2E goes through nginx so /api/v0 exercises the same-origin proxy.
    baseURL: process.env.ARIA_E2E_BASE_URL ?? "http://localhost",
    ignoreHTTPSErrors: ignoreHttpsErrors,
    trace: "on-first-retry",
  },
  webServer: undefined,
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
