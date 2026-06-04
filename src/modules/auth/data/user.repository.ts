import { getDatabase } from "@/modules/shared/database/in-memory-database";
import type { User } from "../domain/auth.types";

/**
 * Persistence contract for Users. Async so a future Postgres adapter can
 * implement the same port without changing the auth service (DIP).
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

/** Returns the Users repository bound to the local database's users table. */
export function getUserRepository(): UserRepository {
  return new InMemoryUserRepository(getDatabase().users);
}
