import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    globalSetup: ["./__tests__/setup/global-setup.ts"],
    // A shared real Postgres database backs every test file now (no more
    // in-memory adapter): parallel files would race on the same tables, so
    // files run serially. Tests within a file are still concurrent as usual.
    fileParallelism: false,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.claude/worktrees/**",
      // Playwright specs live in e2e/ and run via `pnpm test:e2e`, not Vitest.
      "e2e/**",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "dist/",
        "__tests__/",
        "*.config.*",
        "coverage/",
        "scripts/",
        "**/migrations/**",
        "routines/*.ts",
      ],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 90,
        statements: 90,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
