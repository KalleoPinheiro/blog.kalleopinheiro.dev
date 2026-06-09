import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type DraftRepository,
  InMemoryDraftRepository,
  PostgresDraftRepository,
} from "./draft.repository";
import {
  InMemoryProposalRepository,
  PostgresProposalRepository,
  type ProposalRepository,
} from "./proposal.repository";
import {
  InMemoryRawItemRepository,
  PostgresRawItemRepository,
  type RawItemRepository,
} from "./raw-item.repository";

/** Repositories bound to one transactional context for cross-aggregate writes. */
export interface CurationTransaction {
  readonly proposals: ProposalRepository;
  readonly rawItems: RawItemRepository;
  readonly drafts: DraftRepository;
}

/** Runs `work` against repositories sharing a transaction (rollback on throw). */
export type CurationTransactionRunner = <T>(
  work: (tx: CurationTransaction) => Promise<T>,
) => Promise<T>;

/**
 * Cross-aggregate transaction boundary for curation (spec §2.4 / §5.2 G2). In
 * Postgres mode `work` runs in a single DB transaction — a throw rolls back both
 * the consume side effect (the RawItem compare-and-set) and the Proposal insert,
 * so a partial write is impossible. The in-memory mode (test-only) runs the same
 * `work` sequentially against the shared maps.
 */
export function withCurationTransaction<T>(
  work: (tx: CurationTransaction) => Promise<T>,
): Promise<T> {
  if (resolveDbMode() === "postgres") {
    return getDb().transaction((tx) =>
      work({
        proposals: new PostgresProposalRepository(tx as unknown as Database),
        rawItems: new PostgresRawItemRepository(tx as unknown as Database),
        drafts: new PostgresDraftRepository(tx as unknown as Database),
      }),
    );
  }
  const db = getDatabase();
  return work({
    proposals: new InMemoryProposalRepository(db.proposals),
    rawItems: new InMemoryRawItemRepository(db.rawItems),
    drafts: new InMemoryDraftRepository(db.drafts),
  });
}
