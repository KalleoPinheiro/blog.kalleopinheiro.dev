import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;

/**
 * Hashes a plaintext password with scrypt and a random salt. Returns a
 * "salt:derivedKey" hex string. Uses node:crypto only — no native deps.
 */
export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(plain, salt, KEY_LENGTH).toString("hex");
  return `${salt}:${derivedKey}`;
}

/** Verifies a plaintext password against a stored "salt:derivedKey" hash. */
export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, key] = stored.split(":");
  if (!salt || !key) {
    return false;
  }
  const derivedKey = scryptSync(plain, salt, KEY_LENGTH);
  const storedKey = Buffer.from(key, "hex");
  return (
    storedKey.length === derivedKey.length &&
    timingSafeEqual(storedKey, derivedKey)
  );
}
