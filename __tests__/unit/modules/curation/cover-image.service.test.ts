import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type CoverImageGenerator,
  createOpenAiCoverImageGenerator,
  generateCoverImage,
  isCoverImageConfigured,
} from "@/modules/curation/services/cover-image.service";
import { createMockPost } from "@/modules/posts/data/post.mock";
import type { PostRepository } from "@/modules/posts/data/post.repository";

const silentLogger = { error: vi.fn() };

/** A PostRepository exposing only `update` (the sole method this service uses). */
function postsWith(update: PostRepository["update"]): PostRepository {
  return { update } as unknown as PostRepository;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o isCoverImageConfigured", () => {
  it("Deve ser true quando OPENAI_API_KEY está definido", () => {
    // Arrange
    vi.stubEnv("OPENAI_API_KEY", "sk-test");

    // Act & Assert
    expect(isCoverImageConfigured()).toBe(true);
  });

  it("Deve ser false quando OPENAI_API_KEY está ausente ou em branco", () => {
    // Arrange
    vi.stubEnv("OPENAI_API_KEY", "   ");

    // Act & Assert
    expect(isCoverImageConfigured()).toBe(false);
  });
});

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
      .mockRejectedValue(new Error("openai down"));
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

describe("Dado o gerador OpenAI de cover image", () => {
  it("Deve chamar images.generate e retornar a URL", async () => {
    // Arrange
    const generate = vi
      .fn()
      .mockResolvedValue({ data: [{ url: "https://cdn/x.png" }] });
    const client = { images: { generate } } as never;

    // Act
    const url = await createOpenAiCoverImageGenerator(
      client,
      "dall-e-3",
    )("um prompt");

    // Assert
    expect(url).toBe("https://cdn/x.png");
    expect(generate).toHaveBeenCalledWith({
      model: "dall-e-3",
      prompt: "um prompt",
      n: 1,
    });
  });

  it("Deve lançar quando a resposta não traz URL", async () => {
    // Arrange
    const generate = vi.fn().mockResolvedValue({ data: [{}] });
    const client = { images: { generate } } as never;

    // Act & Assert
    await expect(
      createOpenAiCoverImageGenerator(client)("um prompt"),
    ).rejects.toThrow(/no URL/);
  });
});
