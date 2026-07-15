import { sql } from "drizzle-orm";
import { getDb } from "@/modules/shared/database/client";

/**
 * Every table in the schema (spec: 12 tables across posts/auth/curation/
 * routines/cms/idempotency). Kept as a flat list — rather than deriving it
 * from the schema module — so a truncate never silently grows or shrinks
 * when a table is added without updating this file.
 */
export const ALL_TABLES = [
  "posts",
  "users",
  "raw_items",
  "proposals",
  "drafts",
  "push_subscriptions",
  "idempotency_keys",
  "login_attempts",
  "routine_health",
  "cms_documents",
  "cms_versions",
  "cms_globals",
] as const;

/**
 * Empties every table between tests (real Postgres, no in-memory adapter to
 * reset instead). `RESTART IDENTITY CASCADE` also resets any serial sequence
 * and follows FK references, so table order here doesn't matter.
 */
export async function truncateAllTables(): Promise<void> {
  const tableList = ALL_TABLES.join(", ");
  await getDb().execute(
    sql.raw(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`),
  );
}
