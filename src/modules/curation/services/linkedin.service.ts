import type { PostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";

/** The article share posted to LinkedIn. */
export interface LinkedInShare {
  /** Canonical public URL of the post. */
  readonly url: string;
  readonly title: string;
  /** Commentary / description text (the post excerpt). */
  readonly text: string;
}

/** Publishes a share to LinkedIn. Injectable so tests never hit the network. */
export type LinkedInPoster = (
  share: LinkedInShare,
  signal?: AbortSignal,
) => Promise<void>;

/** Minimal logger surface; satisfied by `console`. */
export type LinkedInLogger = Pick<Console, "error">;

/** Minimal `fetch` surface, injectable for tests. */
type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

/** Default LinkedIn REST API version (YYYYMM) when none is configured. */
const DEFAULT_API_VERSION = "202401";

/**
 * True when both `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_AUTHOR_URN` are present —
 * the cross-post is opt-in and the author URN is required by the LinkedIn API.
 */
export function isLinkedInConfigured(): boolean {
  return Boolean(
    process.env.LINKEDIN_ACCESS_TOKEN?.trim() &&
      process.env.LINKEDIN_AUTHOR_URN?.trim(),
  );
}

/** Injected collaborators for {@link crossPostToLinkedIn}. */
export interface CrossPostDeps {
  readonly post: Post;
  /** Canonical public URL of the published post. */
  readonly postUrl: string;
  readonly share: LinkedInPoster;
  readonly posts: PostRepository;
  readonly logger?: LinkedInLogger;
  /** Aborts the in-flight request when the publish deadline fires. */
  readonly signal?: AbortSignal;
}

/**
 * Best-effort, post-commit LinkedIn cross-post (spec §2.5 / B6, Phase 6).
 * Keyed by the Post (`linkedinCrossPostedAt`): a no-op when already
 * cross-posted, so a retry never reposts — mirrors the cover-image guard. On
 * success it records the timestamp. Never throws: a share failure must not
 * revert the committed publication, only skip the cross-post.
 */
export async function crossPostToLinkedIn(deps: CrossPostDeps): Promise<void> {
  const logger = deps.logger ?? console;
  if (deps.post.linkedinCrossPostedAt) {
    return;
  }
  try {
    await deps.share(
      {
        url: deps.postUrl,
        title: deps.post.title,
        text: deps.post.excerpt,
      },
      deps.signal,
    );
    await deps.posts.markLinkedInCrossPosted(deps.post.id);
  } catch (error) {
    // Best-effort (spec §2.5): never revert a committed publication.
    logger.error(
      `[linkedin] cross-post failed for post ${deps.post.id}`,
      error,
    );
  }
}

/**
 * Builds a {@link LinkedInPoster} backed by the LinkedIn REST Posts API. The
 * `fetch` is injectable so the request shape is unit-tested without a network
 * call; credentials default to the environment.
 */
export function createLinkedInPoster(
  options: {
    readonly accessToken: string;
    readonly authorUrn: string;
    readonly apiVersion?: string;
    readonly fetch?: FetchLike;
  } = {
    accessToken: process.env.LINKEDIN_ACCESS_TOKEN ?? "",
    authorUrn: process.env.LINKEDIN_AUTHOR_URN ?? "",
  },
): LinkedInPoster {
  const doFetch = options.fetch ?? (globalThis.fetch as FetchLike);
  // Truthy fallback so a blank options value or `LINKEDIN_API_VERSION=""`
  // (which `.trim()` leaves as "") falls through to the default, not an empty
  // version header.
  const apiVersion =
    options.apiVersion?.trim() ||
    process.env.LINKEDIN_API_VERSION?.trim() ||
    DEFAULT_API_VERSION;

  return async (share, signal) => {
    const response = await doFetch("https://api.linkedin.com/rest/posts", {
      method: "POST",
      signal,
      headers: {
        authorization: `Bearer ${options.accessToken}`,
        "content-type": "application/json",
        "linkedin-version": apiVersion,
        "x-restli-protocol-version": "2.0.0",
      },
      body: JSON.stringify({
        author: options.authorUrn,
        commentary: share.text,
        visibility: "PUBLIC",
        distribution: {
          feedDistribution: "MAIN_FEED",
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        content: {
          article: {
            source: share.url,
            title: share.title,
            description: share.text,
          },
        },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `LinkedIn cross-post failed (${response.status}): ${detail}`,
      );
    }
  };
}
