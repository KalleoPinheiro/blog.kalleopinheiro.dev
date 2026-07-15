import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/**
 * Vitest `globalSetup`: applies every pending migration to `DATABASE_URL`
 * once, before any test file runs, so all suites share one real Postgres
 * schema. No in-memory fallback exists anymore (fase F1): a missing
 * `DATABASE_URL` is a hard failure with actionable guidance, not a silent
 * switch to an ephemeral store.
 */
export default async function setup(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL não definida. Rode `pnpm db:up && pnpm db:migrate` e " +
        "exporte DATABASE_URL antes de rodar os testes, ex.: " +
        "DATABASE_URL=postgres://blog@127.0.0.1:5432/blog pnpm test",
    );
  }

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: "src/modules/shared/database/migrations",
    });
  } finally {
    await pool.end();
  }
}
