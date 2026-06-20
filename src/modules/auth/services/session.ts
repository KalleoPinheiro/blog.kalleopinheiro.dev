import { cookies } from "next/headers";
import type { SessionClaims } from "../domain/auth.types";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from "./constants";
import { signSession, verifySession } from "./jwt";

/** Signs the claims and stores them in an httpOnly session cookie. */
export async function setSessionCookie(claims: SessionClaims): Promise<void> {
  const token = await signSession(claims);
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/** Reads and verifies the current session from the cookie, or null. */
export async function readSession(): Promise<SessionClaims | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySession(token);
}

/** Removes the session cookie. */
export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

/** Guard for route handlers / server actions: returns claims or null. */
export async function requireApiSession(): Promise<SessionClaims | null> {
  return readSession();
}

/**
 * Guard for admin-only handlers: returns the claims only when the session is
 * present AND its role is `admin`, otherwise null. Use this (not
 * `requireApiSession`) on every privileged endpoint so a non-admin session can
 * never reach an admin action — even after a second role is introduced.
 */
export async function requireAdminSession(): Promise<SessionClaims | null> {
  const session = await readSession();
  return session?.role === "admin" ? session : null;
}
