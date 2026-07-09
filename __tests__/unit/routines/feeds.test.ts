import { describe, expect, it } from "vitest";
import { DEFAULT_RSS_FEEDS, parseRssFeeds } from "../../../routines/lib/feeds";

describe("Dado o parsing da lista de feeds", () => {
  it("Deve retornar os feeds padrão quando o valor é indefinido", () => {
    // Arrange
    const input = undefined;

    // Act
    const result = parseRssFeeds(input);

    // Assert
    expect(result).toEqual(DEFAULT_RSS_FEEDS);
    expect(result.length).toBeGreaterThan(0);
  });

  it("Deve retornar os feeds padrão quando o valor é uma string em branco", () => {
    // Arrange
    const raw = "   ";

    // Act
    const result = parseRssFeeds(raw);

    // Assert
    expect(result).toEqual(DEFAULT_RSS_FEEDS);
  });

  it("Deve retornar lista vazia quando o valor é a sentinela 'none'", () => {
    // Arrange
    const raw = "none";

    // Act
    const result = parseRssFeeds(raw);

    // Assert
    expect(result).toEqual([]);
  });

  it("Deve aceitar a sentinela 'none' com espaços e maiúsculas", () => {
    // Arrange
    const raw = "  NONE  ";

    // Act
    const result = parseRssFeeds(raw);

    // Assert
    expect(result).toEqual([]);
  });

  it("Deve dividir por vírgula e ignorar entradas em branco", () => {
    // Arrange
    const raw = "https://a.dev/feed, , https://b.dev/feed ";

    // Act
    const feeds = parseRssFeeds(raw);

    // Assert
    expect(feeds).toEqual([
      { url: "https://a.dev/feed" },
      { url: "https://b.dev/feed" },
    ]);
  });

  it("Deve incluir Medium e Olhar Digital entre os feeds padrão", () => {
    // Arrange
    const urls = DEFAULT_RSS_FEEDS.map((feed) => feed.url);

    // Act
    const hasMedium = urls.some((url) => url.includes("medium.com/feed/tag/"));
    const hasOlharDigital = urls.some((url) =>
      url.includes("olhardigital.com.br"),
    );

    // Assert
    expect(hasMedium).toBe(true);
    expect(hasOlharDigital).toBe(true);
  });
});
