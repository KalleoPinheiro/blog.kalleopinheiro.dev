import type { CurationTransactionRunner } from "../data/curation.transaction";
import type { DraftRepository } from "../data/draft.repository";
import type { ProposalRepository } from "../data/proposal.repository";
import type { RawItemRepository } from "../data/raw-item.repository";
import { canonicalizeSourceUrl } from "../domain/canonicalize-source-url";
import type {
  CreateDraftInput,
  CreateProposalInput,
  CreateRawItemInput,
  Draft,
  DraftStatus,
  Proposal,
  ProposalStatus,
  RawItem,
} from "../domain/curation.types";

/**
 * Outcome of a status transition. `conflict` means the entity was not in the
 * expected state (already moved / not found) — the compare-and-set matched no
 * row (spec §2.4). Callers map it to HTTP 409.
 */
export type TransitionResult<T> =
  | { readonly ok: true; readonly entity: T }
  | { readonly ok: false; readonly reason: "conflict" };

function toTransitionResult<T>(entity: T | undefined): TransitionResult<T> {
  return entity ? { ok: true, entity } : { ok: false, reason: "conflict" };
}

// --- RawItems (Ingest routine) --------------------------------------------

/**
 * Result of ingesting a RawItem. `created: undefined` is the dedup no-op (the
 * canonical sourceUrl was already ingested); `invalid_url` means the URL could
 * not be canonicalized (unsupported scheme / malformed). Callers map these to
 * 201, 200, and 400 respectively.
 */
export type IngestResult =
  | { readonly ok: true; readonly created: RawItem | undefined }
  | { readonly ok: false; readonly reason: "invalid_url" };

/**
 * Canonicalizes the source URL (spec §1.1) and ingests the item with dedup.
 * Canonicalization is the URL validation boundary: a throw becomes `invalid_url`
 * rather than a 500.
 */
export async function ingestRawItem(
  repository: RawItemRepository,
  input: CreateRawItemInput,
): Promise<IngestResult> {
  let sourceUrl: string;
  try {
    sourceUrl = canonicalizeSourceUrl(input.sourceUrl);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  const created = await repository.ingest({ ...input, sourceUrl });
  return { ok: true, created };
}

/**
 * Result of submitting an ideation Proposal. `conflict` means the source RawItem
 * was not `queued` (already consumed / not found) — the §2.4 compare-and-set
 * matched no row, so no Proposal was created (G2). Callers map it to HTTP 409.
 */
export type SubmitProposalResult =
  | { readonly ok: true; readonly proposal: Proposal }
  | { readonly ok: false; readonly reason: "conflict" };

/**
 * Submits a Proposal (spec §5.2). When it originates from a RawItem
 * (`rawItemId`), that item is atomically consumed (`queued → ideated`) inside
 * the same transaction as the Proposal insert: a non-queued item aborts with
 * conflict and the transaction commits no Proposal (G2). A null `rawItemId`
 * (manual origin) just creates the Proposal.
 */
export async function submitProposal(
  runTransaction: CurationTransactionRunner,
  input: CreateProposalInput,
): Promise<SubmitProposalResult> {
  return runTransaction(async (tx) => {
    if (input.rawItemId !== null) {
      const consumed = await tx.rawItems.ideate(input.rawItemId);
      if (!consumed) {
        return { ok: false, reason: "conflict" };
      }
    }
    const proposal = await tx.proposals.create(input);
    return { ok: true, proposal };
  });
}

/**
 * Result of submitting an enriched Draft. `conflict` means the parent Proposal
 * was not `approved` (already drafted / not found) — the §2.4 compare-and-set
 * matched no row, so no Draft was created (G2/G3). Callers map it to HTTP 409.
 */
export type SubmitDraftResult =
  | { readonly ok: true; readonly draft: Draft }
  | { readonly ok: false; readonly reason: "conflict" };

/**
 * Submits a Draft (spec §5.2). The parent Proposal is atomically consumed
 * (`approved → drafted`) inside the same transaction as the Draft insert: a
 * non-approved proposal aborts with conflict and the transaction commits no
 * Draft (G2/G3).
 */
export async function submitDraft(
  runTransaction: CurationTransactionRunner,
  input: CreateDraftInput,
): Promise<SubmitDraftResult> {
  return runTransaction(async (tx) => {
    const consumed = await tx.proposals.markDrafted(input.proposalId);
    if (!consumed) {
      return { ok: false, reason: "conflict" };
    }
    const draft = await tx.drafts.create(input);
    return { ok: true, draft };
  });
}

// --- Proposals (admin review queue) ---------------------------------------

/** Lists proposals, optionally narrowed to a single status (e.g. the queue). */
export async function listProposals(
  repository: ProposalRepository,
  status?: ProposalStatus,
): Promise<Proposal[]> {
  const all = await repository.findAll();
  return status === undefined
    ? all
    : all.filter((proposal) => proposal.status === status);
}

export async function getProposal(
  repository: ProposalRepository,
  id: string,
): Promise<Proposal | undefined> {
  return repository.findById(id);
}

export async function approveProposal(
  repository: ProposalRepository,
  id: string,
): Promise<TransitionResult<Proposal>> {
  return toTransitionResult(await repository.approve(id));
}

export async function rejectProposal(
  repository: ProposalRepository,
  id: string,
): Promise<TransitionResult<Proposal>> {
  return toTransitionResult(await repository.reject(id));
}

export async function requestProposalRevision(
  repository: ProposalRepository,
  id: string,
  notes: string,
): Promise<TransitionResult<Proposal>> {
  return toTransitionResult(await repository.requestRevision(id, notes));
}

/** Re-submits a Proposal after a revision request (revision_requested → pending). */
export async function resubmitProposal(
  repository: ProposalRepository,
  id: string,
): Promise<TransitionResult<Proposal>> {
  return toTransitionResult(await repository.resubmit(id));
}

// --- Drafts (admin review queue) ------------------------------------------

/** Lists drafts, optionally narrowed to a single status. */
export async function listDrafts(
  repository: DraftRepository,
  status?: DraftStatus,
): Promise<Draft[]> {
  const all = await repository.findAll();
  return status === undefined
    ? all
    : all.filter((draft) => draft.status === status);
}

export async function getDraft(
  repository: DraftRepository,
  id: string,
): Promise<Draft | undefined> {
  return repository.findById(id);
}

export async function approveDraft(
  repository: DraftRepository,
  id: string,
): Promise<TransitionResult<Draft>> {
  return toTransitionResult(await repository.approve(id));
}

export async function requestDraftEdit(
  repository: DraftRepository,
  id: string,
  notes: string,
): Promise<TransitionResult<Draft>> {
  return toTransitionResult(await repository.requestEdit(id, notes));
}

/** Re-submits a Draft after an edit request (edit_requested → pending). */
export async function resubmitDraft(
  repository: DraftRepository,
  id: string,
): Promise<TransitionResult<Draft>> {
  return toTransitionResult(await repository.resubmit(id));
}
