import { describe, expect, it } from "vitest";
import { filterPostsByTagSlug, summarizeTags } from "@/lib/tags";

function tagged(tags: string[]) {
  return { tags };
}

describe("Dado o summarizeTags", () => {
  it("Deve agregar tags com contagem de posts", () => {
    // Arrange
    const posts = [tagged(["React", "TypeScript"]), tagged(["React"])];

    // Act
    const summary = summarizeTags(posts);

    // Assert
    expect(summary).toEqual([
      { tag: "React", slug: "react", count: 2 },
      { tag: "TypeScript", slug: "typescript", count: 1 },
    ]);
  });

  it("Deve deduplicar tags ignorando caixa, preservando a primeira grafia", () => {
    const summary = summarizeTags([tagged(["Next.js"]), tagged(["next.js"])]);
    expect(summary).toEqual([{ tag: "Next.js", slug: "next.js", count: 2 }]);
  });

  it("Deve ordenar por contagem decrescente e desempatar alfabeticamente", () => {
    const summary = summarizeTags([
      tagged(["Zed", "Alpha"]),
      tagged(["Beta", "Alpha"]),
    ]);
    expect(summary.map((item) => item.tag)).toEqual(["Alpha", "Beta", "Zed"]);
  });

  it("Deve retornar lista vazia quando não há posts", () => {
    expect(summarizeTags([])).toEqual([]);
  });
});

describe("Dado o filterPostsByTagSlug", () => {
  it("Deve filtrar posts pela tag ignorando caixa", () => {
    const react = tagged(["React"]);
    const other = tagged(["CSS"]);
    const result = filterPostsByTagSlug([react, other], "react");
    expect(result.tag).toBe("React");
    expect(result.posts).toEqual([react]);
  });

  it("Deve decodificar slugs com percent-encoding", () => {
    const post = tagged(["Next.js"]);
    const result = filterPostsByTagSlug([post], encodeURIComponent("Next.js"));
    expect(result.tag).toBe("Next.js");
    expect(result.posts).toEqual([post]);
  });

  it("Deve retornar tag undefined e lista vazia quando nenhuma tag casa", () => {
    const result = filterPostsByTagSlug([tagged(["React"])], "inexistente");
    expect(result.tag).toBeUndefined();
    expect(result.posts).toEqual([]);
  });

  it("Deve retornar lista vazia para slug malformado sem lançar erro", () => {
    const result = filterPostsByTagSlug([tagged(["React"])], "%E0%A4%A");
    expect(result.tag).toBeUndefined();
    expect(result.posts).toEqual([]);
  });
});
