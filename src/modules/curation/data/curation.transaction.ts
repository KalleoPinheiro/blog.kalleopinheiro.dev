import { getDb } from "@/modules/shared/database/client";
import {
  type DraftRepository,
  PostgresDraftRepository,
} from "./draft.repository";
import {
  PostgresProposalRepository,
  type ProposalRepository,
} from "./proposal.repository";
import {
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
 * Cross-aggregate transaction boundary for curation (spec §2.4 / §5.2 G2).
 * `work` runs in a single Postgres transaction — a throw rolls back both the
 * consume side effect (the RawItem compare-and-set) and the Proposal insert,
 * so a partial write is impossible.
 */
export function withCurationTransaction<T>(
  work: (tx: CurationTransaction) => Promise<T>,
): Promise<T> {
  return getDb().transaction((tx) =>
    work({
      proposals: new PostgresProposalRepository(tx),
      rawItems: new PostgresRawItemRepository(tx),
      drafts: new PostgresDraftRepository(tx),
    }),
  );
}
