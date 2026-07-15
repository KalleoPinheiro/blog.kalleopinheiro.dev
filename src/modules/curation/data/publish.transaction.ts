import {
  PostgresPostRepository,
  type PostRepository,
} from "@/modules/posts/data/post.repository";
import { getDb } from "@/modules/shared/database/client";
import {
  type DraftRepository,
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
 * `work` runs in a single Postgres transaction — a throw rolls back both the
 * Post insert and the Draft CAS so a partial write is impossible.
 */
export function withPublishTransaction<T>(
  work: (tx: PublishTransaction) => Promise<T>,
): Promise<T> {
  return getDb().transaction((tx) =>
    work({
      drafts: new PostgresDraftRepository(tx),
      posts: new PostgresPostRepository(tx),
    }),
  );
}
