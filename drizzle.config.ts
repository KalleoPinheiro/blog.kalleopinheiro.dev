import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit configuration. The schema directory is the single source of truth
 * for tables; generated SQL migrations are committed under `migrations/`.
 *
 * Migrations need a real session, so `DATABASE_URL` here should point at the
 * **direct** (non-pooled) connection in serverless environments — distinct from
 * the pooled runtime URL used by the app. See persistence.md §8.
 *
 * drizzle-kit runs this file directly (not via tsx/next), so it never loads
 * `.env.local` on its own — load it explicitly here.
 */
config({ path: ".env.local", quiet: true });
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/modules/shared/database/schema",
  out: "./src/modules/shared/database/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
