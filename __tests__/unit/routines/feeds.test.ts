import { describe, expect, it } from "vitest";
import { parseRssFeeds } from "../../../routines/lib/feeds";

describe("Dado o parsing da lista de feeds", () => {
  it("Deve retornar lista vazia quando o valor é indefinido", () => {
    // Arrange
    const input = undefined;

    // Act
    const result = parseRssFeeds(input);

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
});
