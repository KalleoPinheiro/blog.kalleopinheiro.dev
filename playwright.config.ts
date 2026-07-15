import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config (replaces Cypress — spec F3). A single Chromium project
 * runs every spec in `e2e/` against a real Postgres-backed dev server: specs
 * TRUNCATE and re-seed the shared database between tests (see
 * `e2e/helpers.ts`), so `fullyParallel`/`workers` are pinned to serial
 * execution to avoid cross-test races on that shared state.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  // The dev server compiles each route on first visit; the very first
  // navigation of the run (login page) can take >30s cold, so give every
  // test generous headroom instead of flaking on the first spec.
  timeout: 90_000,
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    launchOptions: {
      // In this sandbox the Chromium binary lives outside Playwright's
      // managed cache (no `playwright install` here). CI unsets this var
      // after running `playwright install --with-deps chromium`, so the
      // bundled browser is used instead.
      executablePath: process.env.PW_CHROMIUM_EXECUTABLE,
    },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "pnpm dev",
    port: 3000,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      AUTH_SECRET: process.env.AUTH_SECRET ?? "",
      AUTH_ADMIN_EMAIL: process.env.AUTH_ADMIN_EMAIL ?? "",
      AUTH_ADMIN_PASSWORD: process.env.AUTH_ADMIN_PASSWORD ?? "",
      ROUTINES_API_KEY: process.env.ROUTINES_API_KEY ?? "",
    },
  },
});
