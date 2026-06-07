/** Which persistence adapter the repository factories should bind to. */
export type DbMode = "postgres" | "in-memory";

/** Subset of environment variables that decide the database mode. */
export interface DbModeEnv {
  readonly DATABASE_URL?: string;
  readonly NODE_ENV?: string;
  readonly USE_IN_MEMORY?: string;
}

/**
 * Resolves the persistence mode with **no silent fallback** (persistence.md §7):
 *
 * - `DATABASE_URL` present                  → Postgres (dev, CI, prod)
 * - absent + test mode                      → in-memory
 *   (test mode = NODE_ENV === "test" OR USE_IN_MEMORY === "true")
 * - absent + NOT test mode                  → throw and fail fast
 *
 * The in-memory adapter is reachable only in explicit test mode; outside it a
 * missing `DATABASE_URL` is a fatal misconfiguration rather than an ephemeral
 * store silently serving dev/CI/prod.
 */
export function resolveDbMode(env: DbModeEnv = process.env): DbMode {
  if (env.DATABASE_URL) {
    return "postgres";
  }

  const testMode = env.NODE_ENV === "test" || env.USE_IN_MEMORY === "true";
  if (testMode) {
    return "in-memory";
  }

  throw new Error(
    "DATABASE_URL is required outside test mode. Set it in your environment " +
      "(see .env.example), or opt into the in-memory adapter explicitly with " +
      "NODE_ENV=test or USE_IN_MEMORY=true.",
  );
}
