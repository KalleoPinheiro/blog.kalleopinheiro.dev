import type { DraftRepository } from "../data/draft.repository";
import type { ProposalRepository } from "../data/proposal.repository";
import type { RawItemRepository } from "../data/raw-item.repository";
import { canonicalizeSourceUrl } from "../domain/canonicalize-source-url";
import type {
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
