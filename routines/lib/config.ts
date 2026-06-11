/**
 * Runtime configuration shared by every Claude Code Routine (spec §4.4). A
 * routine talks to the Next.js app over HTTP, so it needs the app's base URL
 * and the Bearer secret that guards `/api/routines/*`.
 */
export interface RoutinesConfig {
  /** Base URL of the Next.js app (no trailing slash), e.g. `https://blog.dev`. */
  readonly baseUrl: string;
  /** `ROUTINES_API_KEY` sent as `Authorization: Bearer <key>`. */
  readonly apiKey: string;
}

/** Drops a single trailing slash so URL joins never produce `//api`. */
function stripTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

/**
 * Reads and validates the routine env contract, failing fast (G13 discipline)
 * with an explicit list of what is missing rather than emitting unauthenticated
 * requests against an undefined host. `env` is injectable for tests.
 */
export function loadRoutinesConfig(
  env: Record<string, string | undefined> = process.env,
): RoutinesConfig {
  const baseUrl = env.ROUTINES_BASE_URL?.trim();
  const apiKey = env.ROUTINES_API_KEY?.trim();

  const missing: string[] = [];
  if (!baseUrl) {
    missing.push("ROUTINES_BASE_URL");
  }
  if (!apiKey) {
    missing.push("ROUTINES_API_KEY");
  }
  if (missing.length > 0) {
    throw new Error(`Missing required routine env vars: ${missing.join(", ")}`);
  }

  return {
    baseUrl: stripTrailingSlash(baseUrl as string),
    apiKey: apiKey as string,
  };
}
