// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { truncateAllTables } from "../../../setup/test-db";

vi.mock("next/cache", () => ({
  unstable_cache:
    <TArgs extends unknown[], TResult>(
      fn: (...args: TArgs) => Promise<TResult>,
    ) =>
    (...args: TArgs) =>
      fn(...args),
}));

import { createMockPost } from "@/modules/posts/data/post.mock";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import { getCachedHomePosts } from "@/modules/posts/services/home-posts-cache";

describe("Dado o getCachedHomePosts", () => {
  beforeEach(truncateAllTables);

  it("Deve retornar todos os posts do repositório ativo", async () => {
    // Arrange
    const a = createMockPost();
    const b = createMockPost({ slug: `${a.slug}-b` });
    const repository = getPostRepository();
    const createdA = await repository.create({
      slug: a.slug,
      category: a.category,
      title: a.title,
      excerpt: a.excerpt,
      date: a.date,
      readMin: a.readMin,
      author: a.author,
      featured: a.featured,
      tags: a.tags,
    });
    const createdB = await repository.create({
      slug: b.slug,
      category: b.category,
      title: b.title,
      excerpt: b.excerpt,
      date: b.date,
      readMin: b.readMin,
      author: b.author,
      featured: b.featured,
      tags: b.tags,
    });

    // Act
    const result = await getCachedHomePosts();

    // Assert
    expect(result).toHaveLength(2);
    expect(result.map((p) => p.id).sort()).toEqual(
      [createdA.id, createdB.id].sort(),
    );
  });
});
