import type { z } from "zod";
import type {
  credentialsSchema,
  roleSchema,
  sessionClaimsSchema,
  userSchema,
} from "./auth.schema";

export type Role = z.infer<typeof roleSchema>;
export type Credentials = z.infer<typeof credentialsSchema>;
export type User = z.infer<typeof userSchema>;
export type SessionClaims = z.infer<typeof sessionClaimsSchema>;

/** Public-facing user shape (no password hash). */
export type PublicUser = Omit<User, "passwordHash">;
