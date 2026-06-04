import type { User } from "@/modules/auth/domain/auth.types";
import type { Post } from "@/modules/posts/domain/post.types";
import { seedDatabase } from "./seed";

/**
 * The local database. In-memory today (Maps as "tables"); a future Postgres
 * adapter would expose the same data through the async repository ports, so
 * controllers/pages/routes never change.
 */
export interface InMemoryDatabase {
  posts: Map<string, Post>;
  users: Map<string, User>;
}

let database: InMemoryDatabase | undefined;

/** Returns the process-wide database singleton, seeded once on first access. */
export function getDatabase(): InMemoryDatabase {
  if (!database) {
    database = { posts: new Map(), users: new Map() };
    seedDatabase(database);
  }
  return database;
}
