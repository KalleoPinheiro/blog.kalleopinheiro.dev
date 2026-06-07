import { pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { ROLES } from "@/modules/auth/domain/auth.schema";

/** Authorization roles — derived from the same source of truth as `roleSchema`. */
export const userRole = pgEnum("user_role", ROLES);

/**
 * Users table. Mirrors the `User` domain type (auth.schema.ts); `passwordHash`
 * stays server-side and is never sent to clients.
 */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: userRole("role").notNull(),
  passwordHash: text("password_hash").notNull(),
});

export type UserRow = typeof users.$inferSelect;
export type UserInsert = typeof users.$inferInsert;
