/** Postgres SQLSTATE for a unique-constraint violation. */
const UNIQUE_VIOLATION = "23505";

/**
 * True when `error` is a Postgres unique-constraint violation (SQLSTATE
 * `23505`). postgres.js surfaces the SQLSTATE on `error.code`; this narrows the
 * value from `unknown` so a caller can map a lost INSERT race (two writers that
 * both passed a pre-check) to a domain conflict instead of letting it surface as
 * a 500.
 */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}
