import type { User } from "@/modules/auth/domain/auth.types";
import type {
  StoredCmsDocument,
  StoredCmsGlobal,
  StoredCmsVersion,
} from "@/modules/cms/data/stored.types";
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
  /** Per-routine failure streak + alert state, keyed by routine name (Phase F). */
  routineHealth: Map<string, { consecutiveFailures: number; alerted: boolean }>;
  /** Failed-login attempts for rate limiting, keyed by a random id. */
  loginAttempts: Map<string, { identifier: string; createdAt: string }>;
  /** Headless CMS document store (docs/cms.md), keyed by document id. */
  cmsDocuments: Map<string, StoredCmsDocument>;
  /** CMS version snapshots, keyed by version id. */
  cmsVersions: Map<string, StoredCmsVersion>;
  /** CMS globals (singletons), keyed by slug. */
  cmsGlobals: Map<string, StoredCmsGlobal>;
}

/**
 * Stored on `globalThis` under a registry symbol so the singleton is shared
 * across every module bundle in the same Node process. Next.js can evaluate
 * route handlers and server components in separate module registries, each with
 * its own module-level state — a plain `let` would give a route's writes and a
 * page's reads different maps (the G1 defect). `globalThis` unifies them.
 */
const DATABASE_KEY = Symbol.for("blog.inMemoryDatabase");

type GlobalWithDatabase = typeof globalThis & {
  [DATABASE_KEY]?: InMemoryDatabase;
};

/** Returns the process-wide database singleton, seeded once on first access. */
export function getDatabase(): InMemoryDatabase {
  const globalScope = globalThis as GlobalWithDatabase;
  if (!globalScope[DATABASE_KEY]) {
    const database: InMemoryDatabase = {
      posts: new Map(),
      users: new Map(),
      rawItems: new Map(),
      proposals: new Map(),
      drafts: new Map(),
      pushSubscriptions: new Map(),
      idempotencyKeys: new Map(),
      routineHealth: new Map(),
      loginAttempts: new Map(),
      cmsDocuments: new Map(),
      cmsVersions: new Map(),
      cmsGlobals: new Map(),
    };
    seedDatabase(database);
    globalScope[DATABASE_KEY] = database;
  }
  return globalScope[DATABASE_KEY];
}
