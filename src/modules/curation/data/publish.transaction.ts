import {
  InMemoryPostRepository,
  PostgresPostRepository,
  type PostRepository,
} from "@/modules/posts/data/post.repository";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type DraftRepository,
  InMemoryDraftRepository,
  PostgresDraftRepository,
} from "./draft.repository";

/** Repositories bound to one transactional context for the publish side-effect. */
export interface PublishTransaction {
  readonly drafts: DraftRepository;
  readonly posts: PostRepository;
}

/** Runs `work` against repositories sharing a transaction (rollback on throw). */
export type PublishTransactionRunner = <T>(
  work: (tx: PublishTransaction) => Promise<T>,
) => Promise<T>;

/**
 * Cross-aggregate transaction boundary for the publish operation (spec §2.5).
 * In Postgres mode `work` runs in a single DB transaction — a throw rolls back
 * both the Post insert and the Draft CAS so a partial write is impossible.
 * The in-memory mode (test-only) runs the same `work` sequentially.
 */
export function withPublishTransaction<T>(
  work: (tx: PublishTransaction) => Promise<T>,
): Promise<T> {
  if (resolveDbMode() === "postgres") {
    return getDb().transaction((tx) =>
      work({
        drafts: new PostgresDraftRepository(tx as unknown as Database),
        posts: new PostgresPostRepository(tx as unknown as Database),
      }),
    );
  }
  const db = getDatabase();
  return work({
    drafts: new InMemoryDraftRepository(db.drafts),
    posts: new InMemoryPostRepository(db.posts),
  });
}
