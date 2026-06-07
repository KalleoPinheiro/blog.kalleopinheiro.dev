import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

let db: Database | undefined;

/**
 * Returns the process-wide Drizzle client over the postgres.js driver, created
 * once from `DATABASE_URL`.
 *
 * A missing `DATABASE_URL` is a fatal misconfiguration — there is **no silent
 * fallback** to an ephemeral store. The in-memory adapter is reachable only via
 * the repository factories in explicit test mode (see persistence.md §7).
 *
 * The pool is intentionally small (`max: 1`) with prepared statements disabled
 * (`prepare: false`) so the same client is safe behind Supabase's
 * transaction-mode pooler (PgBouncer) in serverless. See persistence.md §8.
 */
export function getDb(): Database {
  if (!db) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is required to connect to Postgres. Set it in your " +
          "environment (see .env.example). The in-memory adapter is only " +
          "available in explicit test mode (NODE_ENV=test or USE_IN_MEMORY=true).",
      );
    }
    db = drizzle(postgres(url, { max: 1, prepare: false }), { schema });
  }
  return db;
}
