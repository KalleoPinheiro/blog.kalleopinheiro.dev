import { describe, expect, it, vi } from "vitest";
import { fetchRssItems, type RssFeed } from "../../../routines/lib/rss-source";

const FEED: RssFeed = { url: "https://example.com/feed.xml", tags: ["blog"] };

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Example</title>
  <item>
    <title>Primeiro post</title>
    <link>https://example.com/first</link>
    <description>Resumo do primeiro</description>
    <pubDate>Wed, 01 Jun 2026 00:00:00 GMT</pubDate>
    <category>ia</category>
  </item>
  <item>
    <title>Sem link</title>
    <description>Item invalido sem link</description>
  </item>
  <item>
    <link>https://example.com/sem-titulo</link>
    <description>Item invalido sem titulo</description>
  </item>
</channel></rss>`;

describe("Dado o discovery de itens RSS", () => {
  it("Deve mapear uma entrada válida para o payload de raw item", async () => {
    // Arrange
    const fetchText = vi.fn().mockResolvedValue(SAMPLE_RSS);

    // Act
    const items = await fetchRssItems(FEED, fetchText);

    // Assert
    expect(fetchText).toHaveBeenCalledWith(FEED.url);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      sourceType: "rss",
      sourceUrl: "https://example.com/first",
      title: "Primeiro post",
      summary: "Resumo do primeiro",
      publishedAt: "2026-06-01T00:00:00.000Z",
      tags: ["blog", "ia"],
    });
  });

  it("Deve descartar entradas que falham o schema (sem link ou sem título)", async () => {
    // Arrange
    const fetchText = vi.fn().mockResolvedValue(SAMPLE_RSS);

    // Act
    const items = await fetchRssItems(FEED, fetchText);

    // Assert: only the single valid item survives
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://example.com/first",
    ]);
  });

  it("Deve usar publishedAt nulo quando a entrada não tem data", async () => {
    // Arrange
    const noDate = `<?xml version="1.0"?><rss version="2.0"><channel>
      <item><title>Sem data</title><link>https://example.com/x</link></item>
    </channel></rss>`;
    const fetchText = vi.fn().mockResolvedValue(noDate);

    // Act
    const items = await fetchRssItems(FEED, fetchText);

    // Assert
    expect(items[0].publishedAt).toBeNull();
  });
});
