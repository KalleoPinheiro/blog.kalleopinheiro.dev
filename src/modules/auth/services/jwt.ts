import { jwtVerify, SignJWT } from "jose";
import { sessionClaimsSchema } from "../domain/auth.schema";
import type { SessionClaims } from "../domain/auth.types";

const ALGORITHM = "HS256";
const EXPIRATION = "8h";

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET environment variable is not set");
  }
  return new TextEncoder().encode(secret);
}

/** Signs the session claims into a compact JWT (HS256). */
export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(EXPIRATION)
    .sign(getSecretKey());
}

/** Verifies a session JWT and returns its claims, or null when invalid/expired. */
export async function verifySession(
  token: string,
): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: [ALGORITHM],
    });
    const parsed = sessionClaimsSchema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
