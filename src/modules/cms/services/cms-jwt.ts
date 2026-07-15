import { jwtVerify, SignJWT } from "jose";

/** Claims carried by a CMS auth token (which doc, of which auth collection). */
export interface CmsTokenClaims {
  readonly id: string;
  readonly collection: string;
  readonly email: string;
}

const ALGORITHM = "HS256";

/** Cookie that carries the CMS token for browser clients. */
export const CMS_TOKEN_COOKIE = "cms-token";

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET environment variable is not set");
  }
  // Domain separation: a CMS token must never validate as a blog session.
  return new TextEncoder().encode(`cms:${secret}`);
}

/** Signs CMS claims into a compact JWT expiring in `expiresInSeconds`. */
export async function signCmsToken(
  claims: CmsTokenClaims,
  expiresInSeconds: number,
): Promise<{ token: string; exp: number }> {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const token = await new SignJWT({
    collection: claims.collection,
    email: claims.email,
  })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(claims.id)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(getSecretKey());
  return { token, exp };
}

/** Verifies a CMS token, returning its claims or null when invalid/expired. */
export async function verifyCmsToken(
  token: string,
): Promise<CmsTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: [ALGORITHM],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.collection !== "string" ||
      typeof payload.email !== "string"
    ) {
      return null;
    }
    return {
      id: payload.sub,
      collection: payload.collection,
      email: payload.email,
    };
  } catch {
    return null;
  }
}
