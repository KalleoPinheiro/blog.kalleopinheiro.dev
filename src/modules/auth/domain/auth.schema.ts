import { z } from "zod";

/** Authorization roles. Single role for now; extend as the app grows. */
export const roleSchema = z.enum(["admin"]);

/** Login credentials submitted by a user. */
export const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

/** A persisted user record (lives in the database, never sent to the client raw). */
export const userSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string().min(1),
  role: roleSchema,
  passwordHash: z.string().min(1),
});

/** Claims encoded in the session JWT. No secrets (no passwordHash). */
export const sessionClaimsSchema = z.object({
  sub: z.uuid(),
  email: z.email(),
  name: z.string().min(1),
  role: roleSchema,
});
