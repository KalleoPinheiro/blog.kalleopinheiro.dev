"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { readSession } from "@/modules/auth/services/session";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import { HOME_POSTS_CACHE_TAG } from "@/modules/posts/services/home-posts-cache";
import {
  approveDraft,
  approveProposal,
  discardRawItem,
  publishDraft,
  rejectProposal,
  requestDraftEdit,
  requestProposalRevision,
  type TransitionResult,
} from "../api/curation.controller";
import { getDraftRepository } from "../data/draft.repository";
import { getProposalRepository } from "../data/proposal.repository";
import { withPublishTransaction } from "../data/publish.transaction";
import { getRawItemRepository } from "../data/raw-item.repository";
import { runPublishSideEffects } from "../services/publish-side-effects";

export type AdminActionResult =
  | { success: true }
  | { success: false; error: string };

const UNAUTHORIZED: AdminActionResult = {
  success: false,
  error: "Não autorizado",
};

/** Review notes must be non-empty (revision/edit requests carry a reason). */
const notesSchema = z.string().trim().min(1);

async function isAdmin(): Promise<boolean> {
  const session = await readSession();
  return session?.role === "admin";
}

/** Maps a controller TransitionResult to an action result, revalidating on success. */
function toActionResult(result: TransitionResult<unknown>): AdminActionResult {
  if (!result.ok) {
    return {
      success: false,
      error: "Conflito: o item não está no estado esperado",
    };
  }
  revalidatePath("/admin/curation");
  return { success: true };
}

export async function approveProposalAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await approveProposal(getProposalRepository(), id));
}

export async function rejectProposalAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await rejectProposal(getProposalRepository(), id));
}

/** Discards a RawItem (`new|queued → discarded`, spec §2.1). */
export async function discardRawItemAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await discardRawItem(getRawItemRepository(), id));
}

export async function requestProposalRevisionAction(
  id: string,
  notes: unknown,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  const parsed = notesSchema.safeParse(notes);
  if (!parsed.success) {
    return { success: false, error: "Informe as notas da revisão" };
  }
  return toActionResult(
    await requestProposalRevision(getProposalRepository(), id, parsed.data),
  );
}

export async function approveDraftAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  return toActionResult(await approveDraft(getDraftRepository(), id));
}

export async function requestDraftEditAction(
  id: string,
  notes: unknown,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  const parsed = notesSchema.safeParse(notes);
  if (!parsed.success) {
    return { success: false, error: "Informe as notas da edição" };
  }
  return toActionResult(
    await requestDraftEdit(getDraftRepository(), id, parsed.data),
  );
}

/** Maps a publish failure reason to a user-facing message. */
const PUBLISH_ERRORS = {
  conflict: "Conflito: o rascunho não está aprovado",
  slug_taken: "O slug já está em uso por outro post",
  invalid_category: "A categoria do rascunho não é válida para um post",
} as const;

/**
 * Publishes an approved Draft (spec §2.5): atomically creates the Post and
 * transitions the Draft to `published`. Revalidates the public blog and the
 * admin queue on success so the new post appears immediately.
 */
export async function publishDraftAction(
  id: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  const result = await publishDraft(withPublishTransaction, id);
  if (!result.ok) {
    return { success: false, error: PUBLISH_ERRORS[result.reason] };
  }
  // Best-effort, post-commit (spec §2.5); shared runner keeps this path in
  // sync with the publish-draft routine (Fase 1).
  await runPublishSideEffects({ post: result.post, draft: result.draft });
  revalidateTag(HOME_POSTS_CACHE_TAG, "max");
  revalidatePath("/");
  revalidatePath("/admin/curation");
  return { success: true };
}

/**
 * Re-runs the publish side effects for an already-published Post (Fase 5,
 * B6/B7 minimal retry). Idempotent by design: cover-image is keyed by
 * `coverImageUrl` and LinkedIn by `linkedinCrossPostedAt`, so a second call
 * with nothing pending is a no-op.
 */
export async function retryPublishSideEffectsAction(
  postId: string,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return UNAUTHORIZED;
  }
  const post = await getPostRepository().findById(postId);
  if (!post) {
    return { success: false, error: "Post não encontrado" };
  }
  const draft = await getDraftRepository().findByPublishedPostId(postId);
  if (!draft) {
    return { success: false, error: "Rascunho de origem não encontrado" };
  }
  await runPublishSideEffects({ post, draft, notify: false });
  revalidateTag(HOME_POSTS_CACHE_TAG, "max");
  revalidatePath("/");
  revalidatePath("/admin/curation");
  return { success: true };
}
