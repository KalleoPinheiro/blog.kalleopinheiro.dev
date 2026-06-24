import { describe, expect, it, vi } from "vitest";
import {
  type CoverImageGenerator,
  createPollinationsCoverImageGenerator,
  generateCoverImage,
} from "@/modules/curation/services/cover-image.service";
import { createMockPost } from "@/modules/posts/data/post.mock";
import type { PostRepository } from "@/modules/posts/data/post.repository";

const silentLogger = { error: vi.fn() };

/** A PostRepository exposing only `update` (the sole method this service uses). */
function postsWith(update: PostRepository["update"]): PostRepository {
  return { update } as unknown as PostRepository;
}

describe("Dada a geração best-effort de cover image", () => {
  it("Deve gerar e persistir a URL quando há prompt e o post não tem capa", async () => {
    // Arrange
    const post = createMockPost({ coverImageUrl: null });
    const generate = vi
      .fn<CoverImageGenerator>()
      .mockResolvedValue("https://cdn.example.com/cover.png");
    const update = vi.fn().mockResolvedValue(post);

    // Act
    await generateCoverImage({
      post,
      coverImagePrompt: "  um data center na borda  ",
      posts: postsWith(update),
      generate,
      logger: silentLogger,
    });

    // Assert: prompt is trimmed; the post is patched with the generated URL
    expect(generate).toHaveBeenCalledWith("um data center na borda");
    expect(update).toHaveBeenCalledWith(post.id, {
      coverImageUrl: "https://cdn.example.com/cover.png",
    });
  });

  it("Deve ser no-op quando o post já tem coverImageUrl (idempotente, G11)", async () => {
    // Arrange
    const post = createMockPost({ coverImageUrl: "https://cdn/x.png" });
    const generate = vi.fn<CoverImageGenerator>();
    const update = vi.fn();

    // Act
    await generateCoverImage({
      post,
      coverImagePrompt: "um prompt",
      posts: postsWith(update),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(generate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("Deve ser no-op quando não há prompt", async () => {
    // Arrange
    const post = createMockPost({ coverImageUrl: null });
    const generate = vi.fn<CoverImageGenerator>();
    const update = vi.fn();

    // Act
    await generateCoverImage({
      post,
      coverImagePrompt: null,
      posts: postsWith(update),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(generate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("Não deve lançar quando a geração falha (best-effort)", async () => {
    // Arrange
    const post = createMockPost({ coverImageUrl: null });
    const generate = vi
      .fn<CoverImageGenerator>()
      .mockRejectedValue(new Error("image service down"));
    const update = vi.fn();

    // Act & Assert
    await expect(
      generateCoverImage({
        post,
        coverImagePrompt: "um prompt",
        posts: postsWith(update),
        generate,
        logger: silentLogger,
      }),
    ).resolves.toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });

  it("Não deve lançar quando o update do post falha (best-effort)", async () => {
    // Arrange
    const post = createMockPost({ coverImageUrl: null });
    const generate = vi
      .fn<CoverImageGenerator>()
      .mockResolvedValue("https://cdn/x.png");
    const update = vi.fn().mockRejectedValue(new Error("db down"));

    // Act & Assert
    await expect(
      generateCoverImage({
        post,
        coverImagePrompt: "um prompt",
        posts: postsWith(update),
        generate,
        logger: silentLogger,
      }),
    ).resolves.toBeUndefined();
  });
});

describe("Dado o gerador Pollinations de cover image", () => {
  it("Deve montar a URL key-less com o prompt e dimensões de OG", async () => {
    // Act
    const url = await createPollinationsCoverImageGenerator()(
      "um data center na borda",
    );

    // Assert
    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://image.pollinations.ai");
    expect(parsed.pathname).toBe("/prompt/um%20data%20center%20na%20borda");
    expect(parsed.searchParams.get("width")).toBe("1200");
    expect(parsed.searchParams.get("height")).toBe("630");
    expect(parsed.searchParams.get("nologo")).toBe("true");
  });

  it("Deve codificar caracteres especiais do prompt no path", async () => {
    // Act
    const url = await createPollinationsCoverImageGenerator()("a/b?c & d");

    // Assert: nothing in the prompt leaks into the path or query structure.
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/prompt/a%2Fb%3Fc%20%26%20d");
    expect(parsed.searchParams.get("width")).toBe("1200");
  });
});
