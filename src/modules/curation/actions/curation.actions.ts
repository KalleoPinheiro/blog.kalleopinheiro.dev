"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readSession } from "@/modules/auth/services/session";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";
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
import {
  createPollinationsCoverImageGenerator,
  generateCoverImage,
} from "../services/cover-image.service";
import {
  createLinkedInPoster,
  crossPostToLinkedIn,
  isLinkedInConfigured,
} from "../services/linkedin.service";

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
  // Best-effort, post-commit (spec §2.5). Each side effect is bounded by a
  // deadline and never rethrows, so a slow or failing image/cross-post can't
  // hang the request or revert the committed publication.
  await withDeadline("cover-image", () =>
    generateCoverImageForPost(result.post, result.draft.coverImagePrompt),
  );
  await withDeadline("linkedin", (signal) =>
    crossPostPublishedPost(result.post, signal),
  );
  revalidatePath("/");
  revalidatePath("/admin/curation");
  return { success: true };
}

/** Upper bound for a single post-commit side effect on the request path. */
const SIDE_EFFECT_TIMEOUT_MS = 10_000;

/**
 * Runs a best-effort side effect under a deadline, swallowing any error or
 * timeout so publication always succeeds. `label` identifies the effect in logs.
 */
async function withDeadline(
  label: string,
  run: (signal: AbortSignal) => Promise<void>,
): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      // Cancel the in-flight request so a timed-out side effect doesn't keep
      // running (and can't write after the publication has been revalidated).
      controller.abort();
      reject(new Error(`${label} side effect timed out`));
    }, SIDE_EFFECT_TIMEOUT_MS);
  });
  try {
    await Promise.race([run(controller.signal), deadline]);
  } catch (error) {
    console.error(`[publish] ${label} side effect failed`, error);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Generates and attaches a cover image after a successful publish, from the
 * draft's cover prompt via the keyless Pollinations generator. Awaited so the
 * revalidated pages reflect the new image, but the underlying service never
 * throws and no-ops without a prompt — an image failure leaves the post
 * published.
 */
async function generateCoverImageForPost(
  post: Post,
  coverImagePrompt: string | null,
): Promise<void> {
  await generateCoverImage({
    post,
    coverImagePrompt,
    posts: getPostRepository(),
    generate: createPollinationsCoverImageGenerator(),
  });
}

/**
 * Public site origin (no trailing slash) from `SITE_URL`, or `null` when unset.
 * No localhost fallback: a cross-post must never publish a non-public link.
 */
function siteUrl(): string | null {
  const raw = process.env.SITE_URL?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
}

/**
 * Cross-posts a freshly-published post to LinkedIn, when configured. Skips (and
 * logs) when `SITE_URL` is missing so a localhost link is never shared.
 */
async function crossPostPublishedPost(
  post: Post,
  signal?: AbortSignal,
): Promise<void> {
  if (!isLinkedInConfigured()) {
    return;
  }
  const origin = siteUrl();
  if (!origin) {
    console.error(
      "[publish] SITE_URL is not set — skipping LinkedIn cross-post",
    );
    return;
  }
  await crossPostToLinkedIn({
    post,
    postUrl: `${origin}/posts/${post.slug}`,
    share: createLinkedInPoster(),
    signal,
  });
}
