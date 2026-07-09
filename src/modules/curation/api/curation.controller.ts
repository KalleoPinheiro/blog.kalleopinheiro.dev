import { categoryKeySchema } from "@/modules/posts/domain/post.schema";
import type { Post } from "@/modules/posts/domain/post.types";
import { isUniqueViolation } from "@/modules/shared/database/db-errors";
import type { CurationTransactionRunner } from "../data/curation.transaction";
import type { DraftRepository } from "../data/draft.repository";
import type { ProposalRepository } from "../data/proposal.repository";
import type { PublishTransactionRunner } from "../data/publish.transaction";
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
  RawItemStatus,
} from "../domain/curation.types";
import type { NotificationActionInput } from "../domain/notification-action.schema";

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
 * Canonicalizes the source URL (spec §1.1), ingests the item with dedup, and
 * auto-queues it for ideation. Canonicalization is the URL validation boundary:
 * a throw becomes `invalid_url` rather than a 500 (checked before opening the
 * transaction, so an invalid URL never starts one).
 *
 * Auto-queue (gaps-and-roadmap Phase A): the Ingest routine is the triage actor,
 * so a freshly discovered item transitions `new → queued` immediately —
 * otherwise it would sit in `new` and Ideate, which reads `queued`, would never
 * pick it up. Trend-based selection is applied later, at ideation.
 *
 * The create + queue pair runs inside one transaction (spec B2): without it, a
 * crash between the two writes leaves the item stuck in `new` forever — no
 * other path performs `new → queued`, so it would never be picked up by Ideate.
 */
export async function ingestRawItem(
  runTransaction: CurationTransactionRunner,
  input: CreateRawItemInput,
): Promise<IngestResult> {
  let sourceUrl: string;
  try {
    sourceUrl = canonicalizeSourceUrl(input.sourceUrl);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  return runTransaction(async (tx) => {
    const created = await tx.rawItems.ingest({ ...input, sourceUrl });
    if (!created) {
      // Dedup no-op: a known canonical sourceUrl was re-ingested.
      return { ok: true, created: undefined };
    }
    const queued = await tx.rawItems.queue(created.id);
    // `queue` is a compare-and-set on `new → queued`; it only returns undefined if
    // the row is no longer `new`. We just created it as `new`, so this is
    // effectively unreachable — the fallback is a defensive guard that returns the
    // freshly-created (still `new`) item rather than throwing, so ingestion never
    // fails on this edge.
    return { ok: true, created: queued ?? created };
  });
}

/** Lists raw items, optionally narrowed to a single status (e.g. the queue). */
export async function listRawItems(
  repository: RawItemRepository,
  status?: RawItemStatus,
): Promise<RawItem[]> {
  return status === undefined
    ? repository.findAll()
    : repository.findByStatus(status);
}

/**
 * Finds one RawItem by id (spec 008 §5) — the enrich routine resolves a
 * proposal's `rawItemId` to its `sourceUrl` through this. `null` when absent.
 */
export async function findRawItem(
  repository: RawItemRepository,
  id: string,
): Promise<RawItem | null> {
  return (await repository.findById(id)) ?? null;
}

/** Discards a RawItem (`new|queued → discarded`, spec §2.1). */
export async function discardRawItem(
  repository: RawItemRepository,
  id: string,
): Promise<TransitionResult<RawItem>> {
  return toTransitionResult(await repository.discard(id));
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
  return status === undefined
    ? repository.findAll()
    : repository.findByStatus(status);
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
  return status === undefined
    ? repository.findAll()
    : repository.findByStatus(status);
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

// --- Notification actions (Phase E) ---------------------------------------

/** Repositories a notification action may dispatch to. */
export interface NotificationActionRepositories {
  readonly proposals: ProposalRepository;
  readonly drafts: DraftRepository;
}

/**
 * Outcome of a notification action. `conflict` is the §2.4 compare-and-set miss
 * (entity already moved / not found → 409); `unsupported` is a kind/action pair
 * with no valid transition (a draft has no reject → 400).
 */
export type NotificationActionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "conflict" | "unsupported" };

/**
 * Dispatches a one-tap notification action (Phase E) to the matching status
 * transition. Reuses the existing approve/reject controllers so the notification
 * path and the admin UI share one source of truth. A draft can only be approved
 * from a notification — `reject` is not a draft transition (`unsupported`).
 */
export async function applyNotificationAction(
  repositories: NotificationActionRepositories,
  input: NotificationActionInput,
): Promise<NotificationActionResult> {
  if (input.kind === "proposal") {
    const result =
      input.action === "approve"
        ? await approveProposal(repositories.proposals, input.id)
        : await rejectProposal(repositories.proposals, input.id);
    return result.ok ? { ok: true } : { ok: false, reason: "conflict" };
  }
  if (input.action === "reject") {
    return { ok: false, reason: "unsupported" };
  }
  const result = await approveDraft(repositories.drafts, input.id);
  return result.ok ? { ok: true } : { ok: false, reason: "conflict" };
}

// --- Publish (§2.5) -------------------------------------------------------

/**
 * Result of publishing a Draft. `conflict` means the draft was not `approved`
 * (already published / not found) — the CAS matched no row (spec §2.4).
 * `slug_taken` means the derived slug is already in use (G7). `invalid_category`
 * means the draft's free-text category is not a recognized Post category key.
 */
export type PublishDraftResult =
  | { readonly ok: true; readonly post: Post; readonly draft: Draft }
  | {
      readonly ok: false;
      readonly reason: "conflict" | "slug_taken" | "invalid_category";
    };

const BLOG_AUTHOR = "Kalleo Pinheiro";

const PT_MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

export function formatPublishDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "numeric",
    year: "numeric",
  }).formatToParts(now);

  const day = parts.find((part) => part.type === "day")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "1";
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const monthIndex = Number(month) - 1;

  return `${day} ${PT_MONTHS[monthIndex]} ${year}`;
}

function estimateReadMin(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/**
 * Publishes a Draft (spec §2.5). Within one transaction:
 * 1. Validates the draft is `approved` (CAS guard).
 * 2. Validates the draft category against the Post enum (G7).
 * 3. Checks slug uniqueness in posts (G7).
 * 4. Creates the Post from draft metadata.
 * 5. Transitions the Draft `approved → published`, linking `publishedPostId`.
 * A throw in any step rolls back the entire transaction.
 *
 * The `findBySlug` check (step 3) and the insert (step 4) are not atomic across
 * concurrent publishers, so two publishes of the same slug can both pass the
 * check; the `posts.slug` UNIQUE constraint then rejects the losing INSERT. That
 * lost race is mapped to the same `slug_taken` outcome as the pre-check (G7)
 * rather than surfacing as a 500 — posts has a single unique constraint (slug),
 * so a `23505` here can only be the slug. Any other error is a real fault and is
 * re-thrown (rolling back the transaction).
 */
export async function publishDraft(
  runTransaction: PublishTransactionRunner,
  draftId: string,
): Promise<PublishDraftResult> {
  try {
    return await runTransaction(async (tx) => {
      const draft = await tx.drafts.findById(draftId);
      if (!draft || draft.status !== "approved") {
        return { ok: false, reason: "conflict" };
      }

      const categoryResult = categoryKeySchema.safeParse(draft.category);
      if (!categoryResult.success) {
        return { ok: false, reason: "invalid_category" };
      }

      const existing = await tx.posts.findBySlug(draft.slug);
      if (existing) {
        return { ok: false, reason: "slug_taken" };
      }

      const post = await tx.posts.create({
        slug: draft.slug,
        category: categoryResult.data,
        title: draft.title,
        excerpt: draft.excerpt,
        date: formatPublishDate(),
        readMin: estimateReadMin(draft.content),
        author: BLOG_AUTHOR,
        featured: false,
        coverImageUrl: draft.coverImageUrl,
        tags: draft.tags,
      });

      const publishedDraft = await tx.drafts.publish(draftId, post.id);
      if (!publishedDraft) {
        return { ok: false, reason: "conflict" };
      }

      return { ok: true, post, draft: publishedDraft };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, reason: "slug_taken" };
    }
    throw error;
  }
}
