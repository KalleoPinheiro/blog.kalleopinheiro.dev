import { describe, expect, it, vi } from "vitest";
import {
  fetchHackerNewsItems,
  type HackerNewsConfig,
  hackerNewsSource,
} from "../../../routines/lib/hn-source";

/** A minimal Algolia HN hit, wrapped in the `{ hits }` envelope on response. */
function hit(overrides: Record<string, unknown> = {}) {
  return {
    title: "Uma story do HN",
    url: "https://example.com/artigo",
    created_at: "2026-06-10T08:00:00Z",
    objectID: "123",
    points: 250,
    ...overrides,
  };
}

function response(hits: unknown[]) {
  return { hits };
}

const CONFIG: HackerNewsConfig = { hitsPerPage: 30 };

describe("Dado o discovery de itens do Hacker News", () => {
  it("Deve mapear a story para o payload de raw item quando ela é válida", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue(response([hit()]));

    // Act
    const items = await fetchHackerNewsItems(CONFIG, fetchJson);

    // Assert
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      sourceType: "hackernews",
      sourceUrl: "https://example.com/artigo",
      title: "Uma story do HN",
      summary: null,
      publishedAt: "2026-06-10T08:00:00.000Z",
      tags: [],
    });
  });

  it("Deve consultar a front page quando nenhuma query é configurada", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue(response([]));

    // Act
    await fetchHackerNewsItems({ hitsPerPage: 30 }, fetchJson);

    // Assert
    expect(fetchJson).toHaveBeenCalledWith(
      "https://hn.algolia.com/api/v1/search?hitsPerPage=30&tags=front_page",
    );
  });

  it("Deve buscar stories por relevância quando uma query é configurada", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue(response([]));

    // Act
    await fetchHackerNewsItems({ query: "rust", hitsPerPage: 10 }, fetchJson);

    // Assert
    expect(fetchJson).toHaveBeenCalledWith(
      "https://hn.algolia.com/api/v1/search?hitsPerPage=10&query=rust&tags=story",
    );
  });

  it("Deve aplicar o filtro de pontos quando minPoints é configurado", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue(response([]));

    // Act
    await fetchHackerNewsItems({ minPoints: 100 }, fetchJson);

    // Assert
    expect(fetchJson).toHaveBeenCalledWith(
      "https://hn.algolia.com/api/v1/search?hitsPerPage=30&tags=front_page&numericFilters=points%3E%3D100",
    );
  });

  it("Deve descartar stories sem link (Ask/Show HN) quando a url é nula", async () => {
    // Arrange: a linked story plus a text post with url: null.
    const fetchJson = vi
      .fn()
      .mockResolvedValue(
        response([hit(), hit({ url: null, title: "Ask HN: algo?" })]),
      );

    // Act
    const items = await fetchHackerNewsItems(CONFIG, fetchJson);

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://example.com/artigo",
    ]);
  });

  it("Deve usar publishedAt nulo quando created_at está ausente", async () => {
    // Arrange
    const fetchJson = vi
      .fn()
      .mockResolvedValue(response([hit({ created_at: null })]));

    // Act
    const items = await fetchHackerNewsItems(CONFIG, fetchJson);

    // Assert
    expect(items[0].publishedAt).toBeNull();
  });

  it("Deve descartar entradas não-objeto quando os hits contêm null/strings", async () => {
    // Arrange
    const fetchJson = vi
      .fn()
      .mockResolvedValue(response([null, "not-an-object", hit()]));

    // Act
    const items = await fetchHackerNewsItems(CONFIG, fetchJson);

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://example.com/artigo",
    ]);
  });

  it("Deve retornar vazio quando a resposta não tem o envelope { hits }", async () => {
    // Arrange: Algolia returns an error object instead of `{ hits }`.
    const fetchJson = vi.fn().mockResolvedValue({ error: "rate limited" });

    // Act
    const items = await fetchHackerNewsItems(CONFIG, fetchJson);

    // Assert
    expect(items).toEqual([]);
  });
});

describe("Dada a fonte Hacker News como ItemSource", () => {
  it("Deve expor o label e delegar o discover quando construída via hackerNewsSource", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue(response([hit()]));
    const source = hackerNewsSource({ query: "typescript" }, fetchJson);

    // Act
    const items = await source.discover();

    // Assert
    expect(source.label).toContain("Hacker News");
    expect(source.label).toContain("typescript");
    expect(items).toHaveLength(1);
  });

  it("Deve rotular como front page quando não há query", () => {
    // Arrange / Act
    const source = hackerNewsSource({}, vi.fn());

    // Assert
    expect(source.label).toBe("Hacker News (front page)");
  });
});
