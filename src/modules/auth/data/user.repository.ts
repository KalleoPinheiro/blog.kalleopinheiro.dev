import { eq } from "drizzle-orm";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { type UserRow, users } from "@/modules/shared/database/schema/users";
import type { User } from "../domain/auth.types";

/**
 * Persistence contract for Users. Async so a Postgres adapter can implement the
 * same port without changing the auth service (DIP).
 */
export interface UserRepository {
  findByEmail(email: string): Promise<User | undefined>;
  findById(id: string): Promise<User | undefined>;
}

/** In-memory adapter backed by the database's users table. */
export class InMemoryUserRepository implements UserRepository {
  constructor(private readonly store: Map<string, User>) {}

  async findByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.store.values()).find((user) => user.email === email);
  }

  async findById(id: string): Promise<User | undefined> {
    return this.store.get(id);
  }
}

/** Maps a persisted Postgres row to the `User` domain entity. */
export function toUserEntity(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    passwordHash: row.passwordHash,
  };
}

/** Postgres adapter backed by Drizzle. Implements the same async port (DIP). */
export class PostgresUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  async findByEmail(email: string): Promise<User | undefined> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email));
    return rows[0] ? toUserEntity(rows[0]) : undefined;
  }

  async findById(id: string): Promise<User | undefined> {
    const rows = await this.db.select().from(users).where(eq(users.id, id));
    return rows[0] ? toUserEntity(rows[0]) : undefined;
  }
}

/**
 * Returns the Users repository for the active persistence mode (no silent
 * fallback): Postgres when configured, in-memory only in explicit test mode.
 */
export function getUserRepository(): UserRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresUserRepository(getDb());
  }
  return new InMemoryUserRepository(getDatabase().users);
}
