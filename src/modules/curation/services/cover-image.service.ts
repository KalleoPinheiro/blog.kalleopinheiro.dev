import type { PostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";

/** Generates a cover image from a prompt and returns its URL. Injectable. */
export type CoverImageGenerator = (prompt: string) => Promise<string>;

/** Minimal logger surface; satisfied by `console`. */
export type CoverImageLogger = Pick<Console, "error">;

/** Pollinations.ai text-to-image endpoint — keyless, no account required. */
const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt/";

/** Open Graph cover dimensions (1.91:1), so the image doubles as the share card. */
const COVER_WIDTH = 1200;
const COVER_HEIGHT = 630;

/** Injected collaborators for {@link generateCoverImage}. */
export interface GenerateCoverImageDeps {
  readonly post: Post;
  /** The draft's `coverImagePrompt` (null when the writer produced none). */
  readonly coverImagePrompt: string | null;
  readonly posts: PostRepository;
  readonly generate: CoverImageGenerator;
  readonly logger?: CoverImageLogger;
}

/**
 * Best-effort, post-commit cover-image generation (spec §2.5, Phase 6). Keyed by
 * the Post: it is a no-op when the Post already has a cover image (so a retry
 * never regenerates — G11) or when the draft carried no prompt. On success it
 * patches the Post's `coverImageUrl`. Never throws: a generation or persistence
 * failure must not revert the publication, only skip the image.
 */
export async function generateCoverImage(
  deps: GenerateCoverImageDeps,
): Promise<void> {
  const logger = deps.logger ?? console;
  const prompt = deps.coverImagePrompt?.trim();

  if (deps.post.coverImageUrl || !prompt) {
    return;
  }

  try {
    const url = await deps.generate(prompt);
    await deps.posts.update(deps.post.id, { coverImageUrl: url });
  } catch (error) {
    // Best-effort (spec §2.5): never revert a committed publication.
    logger.error(
      `[cover-image] generation failed for post ${deps.post.id}`,
      error,
    );
  }
}

/**
 * Builds a {@link CoverImageGenerator} backed by Pollinations.ai — a free,
 * key-less text-to-image service. Returns a stable URL that renders the image
 * from the prompt on first fetch, so the LLM-written cover prompt becomes the
 * post's cover with no API key, no credentials, and nothing to store.
 */
export function createPollinationsCoverImageGenerator(): CoverImageGenerator {
  return async (prompt) => {
    const url = new URL(`${POLLINATIONS_BASE}${encodeURIComponent(prompt)}`);
    url.searchParams.set("width", String(COVER_WIDTH));
    url.searchParams.set("height", String(COVER_HEIGHT));
    url.searchParams.set("nologo", "true");
    return url.toString();
  };
}
