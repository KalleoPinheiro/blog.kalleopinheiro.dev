import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  unstable_cache:
    <TArgs extends unknown[], TResult>(
      fn: (...args: TArgs) => Promise<TResult>,
    ) =>
    (...args: TArgs) =>
      fn(...args),
}));

import { createMockPost } from "@/modules/posts/data/post.mock";

const posts = [createMockPost(), createMockPost()];

vi.mock("@/modules/posts/data/post.repository", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/modules/posts/data/post.repository")
    >();
  return {
    ...actual,
    getPostRepository: () =>
      new actual.InMemoryPostRepository(
        new Map(posts.map((post) => [post.id, post])),
      ),
  };
});

import { getCachedHomePosts } from "@/modules/posts/services/home-posts-cache";

describe("Dado o getCachedHomePosts", () => {
  it("Deve retornar todos os posts do repositório ativo", async () => {
    // Act
    const result = await getCachedHomePosts();

    // Assert
    expect(result).toHaveLength(2);
    expect(result.map((p) => p.id).sort()).toEqual(
      posts.map((p) => p.id).sort(),
    );
  });
});
