import OpenAI from "openai";
import type { PostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";

/** Generates a cover image from a prompt and returns its URL. Injectable. */
export type CoverImageGenerator = (prompt: string) => Promise<string>;

/** Minimal logger surface; satisfied by `console`. */
export type CoverImageLogger = Pick<Console, "error">;

/** Default DALL·E model used when none is configured. */
const DEFAULT_IMAGE_MODEL = "dall-e-3";

/** True when `OPENAI_API_KEY` is present — cover-image generation is opt-in. */
export function isCoverImageConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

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
 * Builds a {@link CoverImageGenerator} backed by the OpenAI Images API. The
 * client is injectable so the extraction logic is unit-tested without a network
 * call; the default reads `OPENAI_API_KEY` from the environment.
 */
export function createOpenAiCoverImageGenerator(
  client: Pick<OpenAI, "images"> = new OpenAI(),
  model: string = process.env.OPENAI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL,
): CoverImageGenerator {
  return async (prompt) => {
    const response = await client.images.generate({ model, prompt, n: 1 });
    const url = response.data?.[0]?.url;
    if (!url) {
      throw new Error("OpenAI image response contained no URL");
    }
    return url;
  };
}
