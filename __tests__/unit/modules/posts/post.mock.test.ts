import { describe, expect, it } from "vitest";
import { createMockPost, seedPosts } from "@/modules/posts/data/post.mock";
import { postSchema } from "@/modules/posts/domain/post.schema";

describe("Dado o createMockPost", () => {
  it("Deve gerar um post válido segundo o postSchema", () => {
    // Act
    const post = createMockPost();

    // Assert
    expect(postSchema.safeParse(post).success).toBe(true);
  });

  it("Deve aplicar os overrides fornecidos", () => {
    // Act
    const post = createMockPost({ title: "Título fixo", slug: "slug-fixo" });

    // Assert
    expect(post.title).toBe("Título fixo");
    expect(post.slug).toBe("slug-fixo");
  });
});

describe("Dado o seedPosts", () => {
  it("Deve gerar a quantidade solicitada de posts", () => {
    // Act
    const posts = seedPosts(7);

    // Assert
    expect(posts).toHaveLength(7);
  });

  it("Deve ser determinístico para a mesma semente", () => {
    // Act
    const first = seedPosts(3, 99);
    const second = seedPosts(3, 99);

    // Assert
    expect(first.map((p) => p.slug)).toEqual(second.map((p) => p.slug));
  });

  it("Deve produzir apenas posts válidos", () => {
    // Act
    const posts = seedPosts(5);

    // Assert
    expect(posts.every((post) => postSchema.safeParse(post).success)).toBe(
      true,
    );
  });
});
