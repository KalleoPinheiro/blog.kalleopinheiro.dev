import { describe, expect, it } from "vitest";
import { createMockPost } from "@/modules/posts/data/post.mock";
import {
  filterPostsByTagSlug,
  summarizeTags,
} from "@/modules/posts/services/tag-index";

describe("Dado o summarizeTags", () => {
  it("Deve agregar tags com contagem de posts", () => {
    // Arrange
    const posts = [
      createMockPost({ tags: ["React", "TypeScript"] }),
      createMockPost({ tags: ["React"] }),
    ];

    // Act
    const summary = summarizeTags(posts);

    // Assert
    expect(summary).toEqual([
      { tag: "React", slug: "react", count: 2 },
      { tag: "TypeScript", slug: "typescript", count: 1 },
    ]);
  });

  it("Deve deduplicar tags ignorando caixa, preservando a primeira grafia", () => {
    // Arrange
    const posts = [
      createMockPost({ tags: ["Next.js"] }),
      createMockPost({ tags: ["next.js"] }),
    ];

    // Act
    const summary = summarizeTags(posts);

    // Assert
    expect(summary).toEqual([{ tag: "Next.js", slug: "next.js", count: 2 }]);
  });

  it("Deve ordenar por contagem decrescente e desempatar alfabeticamente", () => {
    // Arrange
    const posts = [
      createMockPost({ tags: ["Zed", "Alpha"] }),
      createMockPost({ tags: ["Beta", "Alpha"] }),
    ];

    // Act
    const summary = summarizeTags(posts);

    // Assert
    expect(summary.map((s) => s.tag)).toEqual(["Alpha", "Beta", "Zed"]);
  });

  it("Deve retornar lista vazia quando não há posts", () => {
    // Arrange / Act / Assert
    expect(summarizeTags([])).toEqual([]);
  });
});

describe("Dado o filterPostsByTagSlug", () => {
  it("Deve filtrar posts pela tag ignorando caixa", () => {
    // Arrange
    const react = createMockPost({ tags: ["React"] });
    const other = createMockPost({ tags: ["CSS"] });

    // Act
    const result = filterPostsByTagSlug([react, other], "react");

    // Assert
    expect(result.tag).toBe("React");
    expect(result.posts).toEqual([react]);
  });

  it("Deve decodificar slugs com percent-encoding", () => {
    // Arrange
    const post = createMockPost({ tags: ["Next.js"] });

    // Act
    const result = filterPostsByTagSlug([post], "next.js");

    // Assert
    expect(result.tag).toBe("Next.js");
    expect(result.posts).toEqual([post]);
  });

  it("Deve retornar tag undefined e lista vazia quando nenhuma tag casa", () => {
    // Arrange
    const post = createMockPost({ tags: ["React"] });

    // Act
    const result = filterPostsByTagSlug([post], "inexistente");

    // Assert
    expect(result.tag).toBeUndefined();
    expect(result.posts).toEqual([]);
  });

  it("Deve retornar lista vazia para slug malformado sem lançar erro", () => {
    // Arrange
    const post = createMockPost({ tags: ["React"] });

    // Act
    const result = filterPostsByTagSlug([post], "%E0%A4%A");

    // Assert
    expect(result.tag).toBeUndefined();
    expect(result.posts).toEqual([]);
  });
});
