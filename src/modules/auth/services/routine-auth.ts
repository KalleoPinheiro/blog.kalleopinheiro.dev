import { createHash, timingSafeEqual } from "node:crypto";

/** SHA-256 digest, so both sides of the comparison are fixed-length buffers. */
function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Validates the `Authorization: Bearer <token>` header against `ROUTINES_API_KEY`
 * for server-to-server routine calls (spec §3.2).
 *
 * The comparison is constant-time (`timingSafeEqual` over SHA-256 digests) so
 * neither the value nor its length leaks via timing (G14) — never a plain `===`.
 * A missing/blank `ROUTINES_API_KEY` is a fatal misconfiguration and denies all
 * access rather than accepting an empty token.
 */
export function requireBearerToken(request: Request): boolean {
  const expected = process.env.ROUTINES_API_KEY?.trim();
  if (!expected) {
    return false;
  }

  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return false;
  }

  const token = header.slice("Bearer ".length);
  return timingSafeEqual(sha256(token), sha256(expected));
}
