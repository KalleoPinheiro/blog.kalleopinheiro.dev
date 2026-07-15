import { sql } from "drizzle-orm";
import { logger } from "@/modules/shared/logging/logger";
import { getDb } from "./client";

/**
 * Readiness of the persistence layer for the healthcheck probe. `status` is
 * `error` when the Postgres ping fails (including a missing `DATABASE_URL`,
 * which `getDb()` rejects fast).
 */
export interface DatabaseHealth {
  readonly status: "ok" | "error";
  readonly mode: "postgres";
}

/**
 * Probes Postgres with a lightweight `select 1`. Never throws — every failure
 * maps to `{ status: "error" }` so the healthcheck route can report `degraded`
 * instead of crashing the probe.
 */
export async function checkDatabase(): Promise<DatabaseHealth> {
  try {
    await getDb().execute(sql`select 1`);
    return { status: "ok", mode: "postgres" };
  } catch (err) {
    logger.warn({ scope: "healthcheck", err }, "database ping failed");
    return { status: "error", mode: "postgres" };
  }
}
