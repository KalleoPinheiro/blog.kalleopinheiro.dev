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
