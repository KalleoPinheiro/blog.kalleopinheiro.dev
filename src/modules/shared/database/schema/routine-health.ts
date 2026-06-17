import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Per-routine health tracking for consecutive-failure alerting (Phase F). One
 * row per routine name (`ingest` / `ideate` / `enrich`), holding the current
 * streak of consecutive failures. A successful run resets it to 0; the alert
 * fires when the streak first crosses the configured threshold.
 */
export const routineHealth = pgTable("routine_health", {
  routine: text("routine").primaryKey(),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type RoutineHealthRow = typeof routineHealth.$inferSelect;
export type RoutineHealthInsert = typeof routineHealth.$inferInsert;
