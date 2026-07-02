import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/curation/services/cover-image.service", () => ({
  createPollinationsCoverImageGenerator: vi.fn(() => vi.fn()),
  generateCoverImage: vi.fn(),
}));
vi.mock("@/modules/curation/services/linkedin.service", () => ({
  isLinkedInConfigured: vi.fn(() => false),
  createLinkedInPoster: vi.fn(() => vi.fn()),
  crossPostToLinkedIn: vi.fn(),
}));
vi.mock("@/modules/notifications/services/notify", () => ({
  notifyDraftPublished: vi.fn(),
}));

import type { Draft } from "@/modules/curation/domain/curation.types";
import { generateCoverImage } from "@/modules/curation/services/cover-image.service";
import {
  crossPostToLinkedIn,
  isLinkedInConfigured,
} from "@/modules/curation/services/linkedin.service";
import { runPublishSideEffects } from "@/modules/curation/services/publish-side-effects";
import { notifyDraftPublished } from "@/modules/notifications/services/notify";
import type { Post } from "@/modules/posts/domain/post.types";

const post: Post = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "titulo-do-post",
  category: "dev",
  title: "Título",
  excerpt: "resumo",
  date: "01 Jan 2026",
  readMin: 5,
  author: "Kalleo Pinheiro",
  tags: ["ts"],
  coverImageUrl: null,
  linkedinCrossPostedAt: null,
  createdAt: "2026-01-01T12:00:00.000Z",
  updatedAt: "2026-01-01T12:00:00.000Z",
};

const draft: Draft = {
  id: "22222222-2222-4222-8222-222222222222",
  proposalId: "33333333-3333-4333-8333-333333333333",
  title: "Título",
  slug: "titulo-do-post",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
  status: "published",
  editNotes: null,
  approvedAt: "2026-01-01T12:00:00.000Z",
  publishedPostId: post.id,
  coverImageUrl: null,
  createdAt: "2026-01-01T12:00:00.000Z",
  updatedAt: "2026-01-01T12:00:00.000Z",
};

beforeEach(() => {
  vi.mocked(generateCoverImage).mockClear();
  vi.mocked(crossPostToLinkedIn).mockClear();
  vi.mocked(notifyDraftPublished).mockClear();
  vi.mocked(isLinkedInConfigured).mockReturnValue(false);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o runPublishSideEffects", () => {
  it("Deve executar cover-image, LinkedIn e notificação", async () => {
    vi.mocked(isLinkedInConfigured).mockReturnValue(true);
    vi.stubEnv("SITE_URL", "https://blog.dev/");

    await runPublishSideEffects({ post, draft });

    expect(generateCoverImage).toHaveBeenCalledWith(
      expect.objectContaining({
        post,
        coverImagePrompt: draft.coverImagePrompt,
      }),
    );
    expect(crossPostToLinkedIn).toHaveBeenCalledWith(
      expect.objectContaining({
        post,
        postUrl: `https://blog.dev/posts/${post.slug}`,
      }),
    );
    expect(notifyDraftPublished).toHaveBeenCalledWith({
      postId: post.id,
      title: post.title,
      slug: post.slug,
    });
  });

  it("Deve nunca propagar falhas de nenhum efeito colateral", async () => {
    vi.mocked(generateCoverImage).mockRejectedValueOnce(new Error("boom"));
    vi.mocked(isLinkedInConfigured).mockReturnValue(true);
    vi.stubEnv("SITE_URL", "https://blog.dev/");
    vi.mocked(crossPostToLinkedIn).mockRejectedValueOnce(new Error("boom"));
    vi.mocked(notifyDraftPublished).mockRejectedValueOnce(new Error("boom"));

    await expect(
      runPublishSideEffects({ post, draft }),
    ).resolves.toBeUndefined();
  });

  it("Deve pular o cross-post quando SITE_URL não está definido", async () => {
    vi.mocked(isLinkedInConfigured).mockReturnValue(true);
    vi.stubEnv("SITE_URL", "");

    await runPublishSideEffects({ post, draft });

    expect(crossPostToLinkedIn).not.toHaveBeenCalled();
  });

  it("Deve pular a notificação quando notify=false (retry)", async () => {
    vi.mocked(isLinkedInConfigured).mockReturnValue(true);
    vi.stubEnv("SITE_URL", "https://blog.dev/");

    await runPublishSideEffects({ post, draft, notify: false });

    expect(generateCoverImage).toHaveBeenCalled();
    expect(crossPostToLinkedIn).toHaveBeenCalled();
    expect(notifyDraftPublished).not.toHaveBeenCalled();
  });
});
