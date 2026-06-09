import type { User } from "@/modules/auth/domain/auth.types";
import type {
  Draft,
  Proposal,
  PushSubscription,
  RawItem,
} from "@/modules/curation/domain/curation.types";
import type { Post } from "@/modules/posts/domain/post.types";
import type { IdempotencyRecord } from "@/modules/shared/idempotency/idempotency.types";
import { seedDatabase } from "./seed";

/**
 * The local in-memory database (Maps as "tables"), reachable only in explicit
 * test mode — the Postgres adapters expose the same data through the async
 * repository ports, so controllers/pages/routes never change.
 */
export interface InMemoryDatabase {
  posts: Map<string, Post>;
  users: Map<string, User>;
  rawItems: Map<string, RawItem>;
  proposals: Map<string, Proposal>;
  drafts: Map<string, Draft>;
  pushSubscriptions: Map<string, PushSubscription>;
  idempotencyKeys: Map<string, IdempotencyRecord>;
}

let database: InMemoryDatabase | undefined;

/** Returns the process-wide database singleton, seeded once on first access. */
export function getDatabase(): InMemoryDatabase {
  if (!database) {
    database = {
      posts: new Map(),
      users: new Map(),
      rawItems: new Map(),
      proposals: new Map(),
      drafts: new Map(),
      pushSubscriptions: new Map(),
      idempotencyKeys: new Map(),
    };
    seedDatabase(database);
  }
  return database;
}
