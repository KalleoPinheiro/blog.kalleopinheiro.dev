import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Per-routine health tracking for consecutive-failure alerting (Phase F). One
 * row per routine name (`ingest` / `ideate` / `enrich`), holding the current
 * streak of consecutive failures and whether an alert has already been sent for
 * the ongoing streak. A successful run resets both; the alert fires when the
 * streak crosses the threshold and `alerted` is still false, and is marked only
 * after delivery so a failed notification is retried on the next failure rather
 * than lost. CHECK constraints keep the domain invariants at the DB layer.
 */
export const routineHealth = pgTable(
  "routine_health",
  {
    routine: text("routine").primaryKey(),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    alerted: boolean("alerted").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "routine_health_routine_check",
      sql`${table.routine} in ('ingest', 'ideate', 'enrich')`,
    ),
    check(
      "routine_health_consecutive_failures_check",
      sql`${table.consecutiveFailures} >= 0`,
    ),
  ],
);

export type RoutineHealthRow = typeof routineHealth.$inferSelect;
export type RoutineHealthInsert = typeof routineHealth.$inferInsert;
