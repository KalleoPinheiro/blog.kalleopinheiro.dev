import { describe, expect, it } from "vitest";
import {
  CURATED_POSTS,
  deterministicUuid,
  toPost,
} from "@/modules/posts/data/seed-posts";
import { postSchema } from "@/modules/posts/domain/post.schema";

describe("Dado o deterministicUuid", () => {
  it("Deve gerar o mesmo uuid para a mesma semente", () => {
    // Act
    const first = deterministicUuid("rsc-mental-model");
    const second = deterministicUuid("rsc-mental-model");

    // Assert
    expect(first).toBe(second);
  });

  it("Deve gerar uuids diferentes para sementes diferentes", () => {
    // Act & Assert
    expect(deterministicUuid("a")).not.toBe(deterministicUuid("b"));
  });

  it("Deve produzir um uuid válido segundo o schema (uuid v5)", () => {
    // Act
    const id = deterministicUuid("css-cascade");

    // Assert
    expect(postSchema.shape.id.safeParse(id).success).toBe(true);
  });
});

describe("Dado o toPost", () => {
  it("Deve promover conteúdo em uma entidade Post válida", () => {
    // Arrange
    const content = CURATED_POSTS[0];

    // Act
    const post = toPost(content, 0);

    // Assert
    expect(postSchema.safeParse(post).success).toBe(true);
    expect(post.slug).toBe(content.slug);
  });

  it("Deve atribuir id determinístico derivado do slug", () => {
    // Act
    const post = toPost(CURATED_POSTS[1], 1);

    // Assert
    expect(post.id).toBe(deterministicUuid(CURATED_POSTS[1].slug));
  });

  it("Deve manter createdAt e updatedAt iguais no seed", () => {
    // Act
    const post = toPost(CURATED_POSTS[2], 2);

    // Assert
    expect(post.createdAt).toBe(post.updatedAt);
  });
});

describe("Dado o CURATED_POSTS", () => {
  it("Deve conter o post em destaque rsc-mental-model", () => {
    // Act
    const featured = CURATED_POSTS.find((post) => post.featured);

    // Assert
    expect(featured?.slug).toBe("rsc-mental-model");
  });
});
