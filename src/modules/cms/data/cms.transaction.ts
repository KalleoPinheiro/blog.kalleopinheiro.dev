import { getDb } from "@/modules/shared/database/client";
import {
  type CmsDocumentRepository,
  PostgresCmsDocumentRepository,
} from "./document.repository";
import {
  type CmsVersionRepository,
  PostgresCmsVersionRepository,
} from "./version.repository";

/** Repositories bound to one transactional context for cross-write CMS ops. */
export interface CmsTransaction {
  readonly documents: CmsDocumentRepository;
  readonly versions: CmsVersionRepository;
}

/** Runs `work` against repositories sharing a transaction (rollback on throw). */
export type CmsTransactionRunner = <T>(
  work: (tx: CmsTransaction) => Promise<T>,
) => Promise<T>;

/**
 * Cross-write transaction boundary for the CMS Local API (docs/cms.md
 * §transações). `work` runs in a single Postgres transaction — a throw rolls
 * back both the document write and its version snapshot, so a crash between
 * the two never leaves an unsnapshotted document or a snapshot without its
 * document. Hooks and side effects (storage, notifications) stay outside the
 * transaction (spec G6: best-effort, never-throw) — only the two writes run
 * inside it.
 */
export function withCmsTransaction<T>(
  work: (tx: CmsTransaction) => Promise<T>,
): Promise<T> {
  return getDb().transaction((tx) =>
    work({
      documents: new PostgresCmsDocumentRepository(tx),
      versions: new PostgresCmsVersionRepository(tx),
    }),
  );
}
