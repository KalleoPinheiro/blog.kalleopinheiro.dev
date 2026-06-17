import { eq, sql } from "drizzle-orm";
import type { RoutineName } from "@/modules/routines/health/routine-run.schema";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { routineHealth } from "@/modules/shared/database/schema/routine-health";

/**
 * Persistence contract for per-routine consecutive-failure streaks (Phase F).
 * `increment` bumps the streak and returns the new value (so the caller can
 * detect a threshold crossing); `reset` clears it on a successful run; `get`
 * exposes the current streak for reads/tests.
 */
export interface RoutineHealthRepository {
  increment(routine: RoutineName): Promise<number>;
  reset(routine: RoutineName): Promise<void>;
  get(routine: RoutineName): Promise<number>;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryRoutineHealthRepository
  implements RoutineHealthRepository
{
  constructor(private readonly store: Map<string, number>) {}

  async increment(routine: RoutineName): Promise<number> {
    const next = (this.store.get(routine) ?? 0) + 1;
    this.store.set(routine, next);
    return next;
  }

  async reset(routine: RoutineName): Promise<void> {
    this.store.set(routine, 0);
  }

  async get(routine: RoutineName): Promise<number> {
    return this.store.get(routine) ?? 0;
  }
}

/** Postgres adapter backed by Drizzle. */
export class PostgresRoutineHealthRepository
  implements RoutineHealthRepository
{
  constructor(private readonly db: Database) {}

  async increment(routine: RoutineName): Promise<number> {
    const rows = await this.db
      .insert(routineHealth)
      .values({ routine, consecutiveFailures: 1 })
      .onConflictDoUpdate({
        target: routineHealth.routine,
        set: {
          consecutiveFailures: sql`${routineHealth.consecutiveFailures} + 1`,
          updatedAt: new Date(),
        },
      })
      .returning({ consecutiveFailures: routineHealth.consecutiveFailures });
    return rows[0].consecutiveFailures;
  }

  async reset(routine: RoutineName): Promise<void> {
    await this.db
      .insert(routineHealth)
      .values({ routine, consecutiveFailures: 0 })
      .onConflictDoUpdate({
        target: routineHealth.routine,
        set: { consecutiveFailures: 0, updatedAt: new Date() },
      });
  }

  async get(routine: RoutineName): Promise<number> {
    const rows = await this.db
      .select({ consecutiveFailures: routineHealth.consecutiveFailures })
      .from(routineHealth)
      .where(eq(routineHealth.routine, routine));
    return rows[0]?.consecutiveFailures ?? 0;
  }
}

/**
 * Returns the RoutineHealth repository for the active persistence mode (no
 * silent fallback): Postgres when configured, in-memory only in test mode.
 */
export function getRoutineHealthRepository(): RoutineHealthRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresRoutineHealthRepository(getDb());
  }
  return new InMemoryRoutineHealthRepository(getDatabase().routineHealth);
}
