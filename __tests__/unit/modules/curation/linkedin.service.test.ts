import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLinkedInPoster,
  crossPostToLinkedIn,
  isLinkedInConfigured,
  type LinkedInPoster,
} from "@/modules/curation/services/linkedin.service";
import { createMockPost } from "@/modules/posts/data/post.mock";
import type { PostRepository } from "@/modules/posts/data/post.repository";

const silentLogger = { error: vi.fn() };

const POST = createMockPost({
  slug: "edge-ai",
  title: "Edge AI na prática",
  excerpt: "Lições de produção rodando modelos na borda.",
  linkedinCrossPostedAt: null,
});

function mockPosts() {
  const markLinkedInCrossPosted = vi.fn().mockResolvedValue(POST);
  const posts = { markLinkedInCrossPosted } as unknown as PostRepository;
  return { posts, markLinkedInCrossPosted };
}

function jsonResponse(status: number, body = ""): Response {
  return new Response(body, { status });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o isLinkedInConfigured", () => {
  it("Deve ser true quando token e author URN estão definidos", () => {
    // Arrange
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "tok");
    vi.stubEnv("LINKEDIN_AUTHOR_URN", "urn:li:person:abc");

    // Act & Assert
    expect(isLinkedInConfigured()).toBe(true);
  });

  it("Deve ser false quando o author URN está ausente", () => {
    // Arrange
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "tok");
    vi.stubEnv("LINKEDIN_AUTHOR_URN", "");

    // Act & Assert
    expect(isLinkedInConfigured()).toBe(false);
  });

  it("Deve ser false quando o token está ausente", () => {
    // Arrange
    vi.stubEnv("LINKEDIN_ACCESS_TOKEN", "");
    vi.stubEnv("LINKEDIN_AUTHOR_URN", "urn:li:person:abc");

    // Act & Assert
    expect(isLinkedInConfigured()).toBe(false);
  });
});

describe("Dado o cross-post best-effort no LinkedIn", () => {
  it("Deve compartilhar a URL, título e excerpt do post", async () => {
    // Arrange
    const share = vi.fn<LinkedInPoster>().mockResolvedValue(undefined);

    // Act
    await crossPostToLinkedIn({
      post: POST,
      postUrl: "https://blog.dev/posts/edge-ai",
      share,
      posts: mockPosts().posts,
      logger: silentLogger,
    });

    // Assert
    expect(share).toHaveBeenCalledWith(
      {
        url: "https://blog.dev/posts/edge-ai",
        title: "Edge AI na prática",
        text: "Lições de produção rodando modelos na borda.",
      },
      undefined,
    );
  });

  it("Deve repassar o AbortSignal ao poster", async () => {
    // Arrange
    const share = vi.fn<LinkedInPoster>().mockResolvedValue(undefined);
    const signal = new AbortController().signal;

    // Act
    await crossPostToLinkedIn({
      post: POST,
      postUrl: "https://blog.dev/posts/edge-ai",
      share,
      posts: mockPosts().posts,
      signal,
      logger: silentLogger,
    });

    // Assert
    expect(share).toHaveBeenCalledWith(expect.anything(), signal);
  });

  it("Não deve lançar quando o share falha (best-effort)", async () => {
    // Arrange
    const share = vi
      .fn<LinkedInPoster>()
      .mockRejectedValue(new Error("linkedin 500"));

    // Act & Assert
    await expect(
      crossPostToLinkedIn({
        post: POST,
        postUrl: "https://blog.dev/posts/edge-ai",
        share,
        posts: mockPosts().posts,
        logger: silentLogger,
      }),
    ).resolves.toBeUndefined();
  });

  it("Deve gravar linkedinCrossPostedAt após o share ter sucesso", async () => {
    // Arrange
    const share = vi.fn<LinkedInPoster>().mockResolvedValue(undefined);
    const { posts, markLinkedInCrossPosted } = mockPosts();

    // Act
    await crossPostToLinkedIn({
      post: POST,
      postUrl: "https://blog.dev/posts/edge-ai",
      share,
      posts,
      logger: silentLogger,
    });

    // Assert
    expect(markLinkedInCrossPosted).toHaveBeenCalledWith(POST.id);
  });

  it("Deve pular (no-op) quando o post já foi cross-postado", async () => {
    // Arrange: keyed by Post — a retry must never repost (B6)
    const share = vi.fn<LinkedInPoster>().mockResolvedValue(undefined);
    const { posts, markLinkedInCrossPosted } = mockPosts();
    const alreadyPosted = createMockPost({
      ...POST,
      linkedinCrossPostedAt: "2026-01-01T00:00:00.000Z",
    });

    // Act
    await crossPostToLinkedIn({
      post: alreadyPosted,
      postUrl: "https://blog.dev/posts/edge-ai",
      share,
      posts,
      logger: silentLogger,
    });

    // Assert
    expect(share).not.toHaveBeenCalled();
    expect(markLinkedInCrossPosted).not.toHaveBeenCalled();
  });
});

describe("Dado o poster do LinkedIn", () => {
  it("Deve postar com Bearer, versão e o corpo do artigo", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201));
    const poster = createLinkedInPoster({
      accessToken: "tok",
      authorUrn: "urn:li:person:abc",
      apiVersion: "202401",
      fetch: fetchMock,
    });

    // Act
    await poster({
      url: "https://blog.dev/posts/edge-ai",
      title: "Edge AI",
      text: "resumo",
    });

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.linkedin.com/rest/posts");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      authorization: "Bearer tok",
      "linkedin-version": "202401",
      "x-restli-protocol-version": "2.0.0",
    });
    const body = JSON.parse(init.body as string);
    expect(body.author).toBe("urn:li:person:abc");
    expect(body.content.article).toMatchObject({
      source: "https://blog.dev/posts/edge-ai",
      title: "Edge AI",
      description: "resumo",
    });
    expect(body.lifecycleState).toBe("PUBLISHED");
  });

  it("Deve usar a versão padrão quando LINKEDIN_API_VERSION está em branco", async () => {
    // Arrange: an empty env version must fall through to the default
    vi.stubEnv("LINKEDIN_API_VERSION", "");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(201));
    const poster = createLinkedInPoster({
      accessToken: "tok",
      authorUrn: "urn:li:person:abc",
      fetch: fetchMock,
    });

    // Act
    await poster({ url: "https://blog.dev/posts/x", title: "X", text: "y" });

    // Assert
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      "linkedin-version": "202401",
    });
  });

  it("Deve lançar quando a resposta é não-2xx", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(401, "unauthorized"));
    const poster = createLinkedInPoster({
      accessToken: "bad",
      authorUrn: "urn:li:person:abc",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(
      poster({ url: "https://blog.dev/posts/x", title: "X", text: "y" }),
    ).rejects.toThrow(/401/);
  });
});
