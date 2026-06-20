import type { LoginAttemptRepository } from "../data/login-attempt.repository";
import type { UserRepository } from "../data/user.repository";
import { credentialsSchema } from "../domain/auth.schema";
import type { Role, SessionClaims } from "../domain/auth.types";
import { verifyPassword } from "./password";

/**
 * Validates credentials against the user repository. Returns the session claims
 * on success, or null on invalid input / unknown user / wrong password.
 */
export async function authenticate(
  rawCredentials: unknown,
  userRepository: UserRepository,
): Promise<SessionClaims | null> {
  const parsed = credentialsSchema.safeParse(rawCredentials);
  if (!parsed.success) {
    return null;
  }
  const user = await userRepository.findByEmail(parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return null;
  }
  return { sub: user.id, email: user.email, name: user.name, role: user.role };
}

/** Authorization check: whether the given claims hold the required role. */
export function requireRole(claims: SessionClaims | null, role: Role): boolean {
  return claims?.role === role;
}

/** Max failed attempts per identifier within {@link THROTTLE_WINDOW_MS}. */
export const MAX_LOGIN_ATTEMPTS = 5;
/** Rolling window for counting failed attempts (15 minutes). */
export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;

/** Outcome of a throttled login: success, bad credentials, or rate-limited. */
export type LoginResult =
  | { readonly ok: true; readonly claims: SessionClaims }
  | { readonly ok: false; readonly reason: "invalid" | "rate_limited" };

/** Normalized rate-limit key (lower-cased email), or null when absent. */
function loginIdentifier(rawCredentials: unknown): string | null {
  if (
    typeof rawCredentials === "object" &&
    rawCredentials !== null &&
    "email" in rawCredentials
  ) {
    const email = (rawCredentials as { email: unknown }).email;
    if (typeof email === "string" && email.trim()) {
      return email.trim().toLowerCase();
    }
  }
  return null;
}

/**
 * Authenticates with per-identifier rate limiting (security hardening). Counts
 * recent failed attempts for the email and rejects with `rate_limited` once the
 * threshold is crossed — before checking the password, so a throttled caller
 * gets no signal. A failed attempt is recorded; a successful one clears the
 * identifier's attempts. `now` is injectable for deterministic tests.
 */
export async function authenticateWithThrottle(
  rawCredentials: unknown,
  userRepository: UserRepository,
  attemptRepository: LoginAttemptRepository,
  now: Date = new Date(),
): Promise<LoginResult> {
  const identifier = loginIdentifier(rawCredentials);
  if (identifier) {
    const since = new Date(now.getTime() - THROTTLE_WINDOW_MS);
    const recent = await attemptRepository.countSince(identifier, since);
    if (recent >= MAX_LOGIN_ATTEMPTS) {
      return { ok: false, reason: "rate_limited" };
    }
  }

  const claims = await authenticate(rawCredentials, userRepository);
  if (!claims) {
    if (identifier) {
      await attemptRepository.record(identifier);
    }
    return { ok: false, reason: "invalid" };
  }

  if (identifier) {
    await attemptRepository.clear(identifier);
  }
  return { ok: true, claims };
}
