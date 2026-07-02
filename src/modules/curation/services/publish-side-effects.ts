import { notifyDraftPublished } from "@/modules/notifications/services/notify";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";
import type { Draft } from "../domain/curation.types";
import {
  createPollinationsCoverImageGenerator,
  generateCoverImage,
} from "./cover-image.service";
import {
  createLinkedInPoster,
  crossPostToLinkedIn,
  isLinkedInConfigured,
} from "./linkedin.service";

/** Upper bound for a single post-commit side effect on the request path. */
const SIDE_EFFECT_TIMEOUT_MS = 10_000;

export interface PublishSideEffectsInput {
  readonly post: Post;
  readonly draft: Draft;
  /** Skip the push/Telegram notification — only cover-image and LinkedIn are
   * idempotent (keyed by `coverImageUrl` / `linkedinCrossPostedAt`), so a
   * retry must not resend "Post publicado". Defaults to `true`. */
  readonly notify?: boolean;
}

/**
 * Runs the three best-effort, post-commit side effects of a publish (spec
 * §2.5 / G6): cover-image generation, LinkedIn cross-post, and the admin push
 * notification. Shared by the admin publish action and the publish-draft
 * routine so both paths behave identically. Each effect is deadline-bounded
 * and never rethrows — a slow or failing side effect can never revert or hang
 * the already-committed publication.
 */
export async function runPublishSideEffects({
  post,
  draft,
  notify = true,
}: PublishSideEffectsInput): Promise<void> {
  const effects = [
    withDeadline("cover-image", () =>
      generateCoverImageForPost(post, draft.coverImagePrompt),
    ),
    withDeadline("linkedin", (signal) => crossPostPublishedPost(post, signal)),
  ];
  if (notify) {
    effects.push(
      withDeadline("notify", () =>
        notifyDraftPublished({
          postId: post.id,
          title: post.title,
          slug: post.slug,
        }),
      ),
    );
  }
  await Promise.all(effects);
}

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
    posts: getPostRepository(),
    signal,
  });
}
