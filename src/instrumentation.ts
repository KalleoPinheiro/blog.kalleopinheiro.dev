import { assertRequiredEnv } from "@/modules/shared/config/env";

/**
 * Next.js boot hook (runs once when the server starts). In production it
 * fail-fasts on a missing required env var so a misconfigured deploy is caught
 * at startup instead of on the first request. In dev/test it is a no-op — the
 * in-memory adapter and partial setups are expected there.
 */
export function register(): void {
  if (process.env.NODE_ENV === "production") {
    assertRequiredEnv();
  }
}
