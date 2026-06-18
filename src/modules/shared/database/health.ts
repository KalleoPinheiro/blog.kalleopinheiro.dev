import { sql } from "drizzle-orm";
import { logger } from "@/modules/shared/logging/logger";
import { getDb } from "./client";
import { type DbMode, resolveDbMode } from "./db-mode";

/**
 * Readiness of the persistence layer for the healthcheck probe.
 * `mode` echoes which adapter is active; `status` is `error` when a Postgres
 * ping fails or the mode cannot be resolved (a missing `DATABASE_URL` outside
 * test mode).
 */
export interface DatabaseHealth {
  readonly status: "ok" | "error";
  readonly mode: DbMode;
}

/**
 * Probes the active persistence adapter. The in-memory adapter is always ready
 * (no connection to verify); Postgres is checked with a lightweight `select 1`.
 * Never throws — every failure maps to `{ status: "error" }` so the healthcheck
 * route can report `degraded` instead of crashing the probe.
 */
export async function checkDatabase(): Promise<DatabaseHealth> {
  let mode: DbMode;
  try {
    mode = resolveDbMode();
  } catch (err) {
    // Mode cannot be resolved (e.g. DATABASE_URL missing outside test mode):
    // the deployment expects Postgres, so report it as an errored Postgres.
    logger.warn(
      { scope: "healthcheck", err },
      "failed to resolve database mode",
    );
    return { status: "error", mode: "postgres" };
  }

  if (mode === "in-memory") {
    return { status: "ok", mode };
  }

  try {
    await getDb().execute(sql`select 1`);
    return { status: "ok", mode };
  } catch (err) {
    logger.warn({ scope: "healthcheck", mode, err }, "database ping failed");
    return { status: "error", mode };
  }
}
