import { and, count, eq, gte } from "drizzle-orm";
import { type Database, getDb } from "@/modules/shared/database/client";
import { loginAttempts } from "@/modules/shared/database/schema/login-attempts";

/**
 * Persistence contract for failed-login attempts (login rate limiting). The
 * throttle records a row on each failed attempt, counts recent rows per
 * identifier within a window to decide whether to block, and clears them on a
 * successful login.
 */
export interface LoginAttemptRepository {
  /** Number of attempts for `identifier` recorded at or after `since`. */
  countSince(identifier: string, since: Date): Promise<number>;
  /** Records one failed attempt for `identifier` (now). */
  record(identifier: string): Promise<void>;
  /** Removes all attempts for `identifier` (called on a successful login). */
  clear(identifier: string): Promise<void>;
}

/** Postgres adapter backed by Drizzle. */
export class PostgresLoginAttemptRepository implements LoginAttemptRepository {
  constructor(private readonly db: Database) {}

  async countSince(identifier: string, since: Date): Promise<number> {
    const rows = await this.db
      .select({ value: count() })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts.identifier, identifier),
          gte(loginAttempts.createdAt, since),
        ),
      );
    return rows[0]?.value ?? 0;
  }

  async record(identifier: string): Promise<void> {
    await this.db.insert(loginAttempts).values({ identifier });
  }

  async clear(identifier: string): Promise<void> {
    await this.db
      .delete(loginAttempts)
      .where(eq(loginAttempts.identifier, identifier));
  }
}

/** Returns the LoginAttempt repository (Postgres, the only adapter — spec §7). */
export function getLoginAttemptRepository(): LoginAttemptRepository {
  return new PostgresLoginAttemptRepository(getDb());
}
