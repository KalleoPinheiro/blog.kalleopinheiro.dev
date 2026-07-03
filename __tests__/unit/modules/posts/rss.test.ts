import { describe, expect, it } from "vitest";
import { createMockPost } from "@/modules/posts/data/post.mock";
import { buildRssFeed } from "@/modules/posts/services/rss";

const SITE_URL = "https://blog.kalleopinheiro.dev";

describe("Dado o buildRssFeed", () => {
  it("Deve gerar um feed RSS 2.0 com canal e itens", () => {
    // Arrange
    const post = createMockPost({
      slug: "meu-post",
      title: "Meu post",
      excerpt: "Resumo do post.",
      createdAt: "2026-05-12T10:00:00.000Z",
    });

    // Act
    const xml = buildRssFeed([post], SITE_URL);

    // Assert
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<rss version="2.0">');
    expect(xml).toContain("<title>Meu post</title>");
    expect(xml).toContain(`<link>${SITE_URL}/posts/meu-post</link>`);
    expect(xml).toContain(
      `<guid isPermaLink="true">${SITE_URL}/posts/meu-post</guid>`,
    );
    expect(xml).toContain("<description>Resumo do post.</description>");
    expect(xml).toContain("<pubDate>Tue, 12 May 2026 10:00:00 GMT</pubDate>");
  });

  it("Deve escapar caracteres especiais de XML no título e excerpt", () => {
    // Arrange
    const post = createMockPost({
      title: "Generics <T> & limites",
      excerpt: "Aspas \"duplas\" & 'simples'",
    });

    // Act
    const xml = buildRssFeed([post], SITE_URL);

    // Assert
    expect(xml).toContain("<title>Generics &lt;T&gt; &amp; limites</title>");
    expect(xml).toContain(
      "<description>Aspas &quot;duplas&quot; &amp; &apos;simples&apos;</description>",
    );
    expect(xml).not.toContain("<T>");
  });

  it("Deve normalizar siteUrl com barra final sem duplicar barras", () => {
    // Arrange
    const post = createMockPost({ slug: "outro-post" });

    // Act
    const xml = buildRssFeed([post], `${SITE_URL}/`);

    // Assert
    expect(xml).toContain(`<link>${SITE_URL}/posts/outro-post</link>`);
    expect(xml).not.toContain("//posts/");
  });

  it("Deve gerar canal válido mesmo sem posts", () => {
    // Arrange / Act
    const xml = buildRssFeed([], SITE_URL);

    // Assert
    expect(xml).toContain("<channel>");
    expect(xml).not.toContain("<item>");
  });
});
