/**
 * Environment variables the app cannot run without in production. Best-effort
 * integrations (VAPID/Web Push, Telegram, OpenAI, LinkedIn) are intentionally
 * excluded — their absence degrades gracefully rather than breaking the app.
 *
 * - `AUTH_SECRET` — signs/verifies the session JWT.
 * - `DATABASE_URL` — the Postgres connection (no in-memory fallback in prod).
 * - `ROUTINES_API_KEY` — Bearer guard for the `/api/routines/*` endpoints.
 */
export const REQUIRED_ENV_VARS = [
  "AUTH_SECRET",
  "DATABASE_URL",
  "ROUTINES_API_KEY",
] as const;

/** Required vars that are unset or blank in `env`, in declaration order. */
export function findMissingEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  return REQUIRED_ENV_VARS.filter((key) => !env[key]?.trim());
}

/**
 * Throws if any required variable is missing, naming all of them at once so a
 * misconfiguration surfaces in one shot rather than one failed request at a
 * time. Called from `instrumentation.ts` at boot (production only).
 */
export function assertRequiredEnv(env: NodeJS.ProcessEnv = process.env): void {
  const missing = findMissingEnv(env);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}. ` +
        "Set them in the deployment environment (see .env.example).",
    );
  }
}
