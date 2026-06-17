import { eq, sql } from "drizzle-orm";
import type { RoutineName } from "@/modules/routines/health/routine-run.schema";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { routineHealth } from "@/modules/shared/database/schema/routine-health";

/** A routine's persisted failure streak and whether it has already alerted. */
export interface RoutineHealthState {
  readonly consecutiveFailures: number;
  readonly alerted: boolean;
}

const INITIAL_STATE: RoutineHealthState = {
  consecutiveFailures: 0,
  alerted: false,
};

/**
 * Persistence contract for per-routine consecutive-failure streaks (Phase F).
 * `recordFailure` bumps the streak and returns the new state (so the caller can
 * detect a threshold crossing and read the prior `alerted` flag); `markAlerted`
 * records that an alert was delivered for the ongoing streak; `reset` clears
 * both on a successful run; `get` exposes the current state for reads/tests.
 */
export interface RoutineHealthRepository {
  recordFailure(routine: RoutineName): Promise<RoutineHealthState>;
  markAlerted(routine: RoutineName): Promise<void>;
  reset(routine: RoutineName): Promise<void>;
  get(routine: RoutineName): Promise<RoutineHealthState>;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryRoutineHealthRepository
  implements RoutineHealthRepository
{
  constructor(private readonly store: Map<string, RoutineHealthState>) {}

  async recordFailure(routine: RoutineName): Promise<RoutineHealthState> {
    const current = this.store.get(routine) ?? INITIAL_STATE;
    const next: RoutineHealthState = {
      consecutiveFailures: current.consecutiveFailures + 1,
      alerted: current.alerted,
    };
    this.store.set(routine, next);
    return next;
  }

  async markAlerted(routine: RoutineName): Promise<void> {
    const current = this.store.get(routine) ?? INITIAL_STATE;
    this.store.set(routine, { ...current, alerted: true });
  }

  async reset(routine: RoutineName): Promise<void> {
    this.store.set(routine, { consecutiveFailures: 0, alerted: false });
  }

  async get(routine: RoutineName): Promise<RoutineHealthState> {
    return this.store.get(routine) ?? INITIAL_STATE;
  }
}

/** Postgres adapter backed by Drizzle. */
export class PostgresRoutineHealthRepository
  implements RoutineHealthRepository
{
  constructor(private readonly db: Database) {}

  async recordFailure(routine: RoutineName): Promise<RoutineHealthState> {
    const rows = await this.db
      .insert(routineHealth)
      .values({ routine, consecutiveFailures: 1, alerted: false })
      .onConflictDoUpdate({
        target: routineHealth.routine,
        set: {
          consecutiveFailures: sql`${routineHealth.consecutiveFailures} + 1`,
          updatedAt: new Date(),
        },
      })
      .returning({
        consecutiveFailures: routineHealth.consecutiveFailures,
        alerted: routineHealth.alerted,
      });
    return rows[0];
  }

  async markAlerted(routine: RoutineName): Promise<void> {
    await this.db
      .update(routineHealth)
      .set({ alerted: true, updatedAt: new Date() })
      .where(eq(routineHealth.routine, routine));
  }

  async reset(routine: RoutineName): Promise<void> {
    await this.db
      .insert(routineHealth)
      .values({ routine, consecutiveFailures: 0, alerted: false })
      .onConflictDoUpdate({
        target: routineHealth.routine,
        set: { consecutiveFailures: 0, alerted: false, updatedAt: new Date() },
      });
  }

  async get(routine: RoutineName): Promise<RoutineHealthState> {
    const rows = await this.db
      .select({
        consecutiveFailures: routineHealth.consecutiveFailures,
        alerted: routineHealth.alerted,
      })
      .from(routineHealth)
      .where(eq(routineHealth.routine, routine));
    return rows[0] ?? INITIAL_STATE;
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
