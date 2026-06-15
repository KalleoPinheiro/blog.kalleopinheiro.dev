import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:3000",
    specPattern: "__tests__/e2e/**/*.cy.ts",
    supportFile: "__tests__/e2e/support/e2e.ts",
    video: true,
    screenshotOnRunFailure: true,
    viewportWidth: 1280,
    viewportHeight: 720,
    allowCypressEnv: false,
    // Surface only the E2E inputs the specs need (read via `cy.env()`), sourced
    // from the process environment — never committed literals. Absent values
    // stay undefined so the specs fail fast with a clear message.
    env: {
      ROUTINES_API_KEY: process.env.ROUTINES_API_KEY,
      E2E_ADMIN_EMAIL: process.env.E2E_ADMIN_EMAIL,
      E2E_ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD,
    },
  },
});
