import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Failed-login attempts, for login rate limiting (security hardening). One row
 * per failed attempt, keyed by a normalized `identifier` (the login email,
 * lower-cased). The login throttle counts recent rows per identifier within a
 * time window and blocks once the threshold is crossed; a successful login
 * clears the identifier's rows. Indexed on `(identifier, created_at)` for the
 * windowed count.
 */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("login_attempts_identifier_created_at_idx").on(
      table.identifier,
      table.createdAt,
    ),
  ],
);

export type LoginAttemptRow = typeof loginAttempts.$inferSelect;
export type LoginAttemptInsert = typeof loginAttempts.$inferInsert;
