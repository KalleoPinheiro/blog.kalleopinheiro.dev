import { describe, expect, it, vi } from "vitest";
import {
  type DevtoConfig,
  devtoSource,
  fetchDevtoItems,
} from "../../../routines/lib/devto-source";

/** A minimal dev.to article as returned by `GET /api/articles`. */
function article(overrides: Record<string, unknown> = {}) {
  return {
    title: "Um artigo dev.to",
    description: "Resumo do artigo",
    url: "https://dev.to/autor/um-artigo-123",
    published_at: "2026-06-10T08:00:00Z",
    tag_list: ["javascript", "webdev"],
    positive_reactions_count: 120,
    public_reactions_count: 130,
    reading_time_minutes: 8,
    ...overrides,
  };
}

const CONFIG: DevtoConfig = { tag: "javascript", perPage: 30 };

describe("Dado o discovery de itens do dev.to", () => {
  it("Deve mapear o artigo para o payload de raw item quando ele é válido", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue([article()]);

    // Act
    const items = await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      sourceType: "devto",
      sourceUrl: "https://dev.to/autor/um-artigo-123",
      title: "Um artigo dev.to",
      summary: "Resumo do artigo",
      publishedAt: "2026-06-10T08:00:00.000Z",
      tags: ["javascript", "webdev"],
    });
  });

  it("Deve consultar a API com tag e per_page quando ambos são configurados", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue([]);

    // Act
    await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(fetchJson).toHaveBeenCalledWith(
      "https://dev.to/api/articles?per_page=30&tag=javascript",
    );
  });

  it("Deve omitir a tag na URL quando não há filtro", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue([]);

    // Act
    await fetchDevtoItems({ perPage: 10 }, fetchJson);

    // Assert
    expect(fetchJson).toHaveBeenCalledWith(
      "https://dev.to/api/articles?per_page=10",
    );
  });

  it("Deve incluir top e tags_exclude na URL quando configurados", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue([]);

    // Act
    await fetchDevtoItems(
      {
        tag: "react",
        perPage: 30,
        top: 7,
        tagsExclude: ["watercooler", "career"],
      },
      fetchJson,
    );

    // Assert
    expect(fetchJson).toHaveBeenCalledWith(
      "https://dev.to/api/articles?per_page=30&tag=react&top=7&tags_exclude=watercooler%2Ccareer",
    );
  });

  it("Deve descartar artigos quando falham o schema (sem url ou título)", async () => {
    // Arrange: one valid, one missing url, one missing title.
    const fetchJson = vi
      .fn()
      .mockResolvedValue([
        article(),
        article({ url: undefined, title: "Sem url" }),
        article({ title: "", url: "https://dev.to/x/sem-titulo-9" }),
      ]);

    // Act
    const items = await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://dev.to/autor/um-artigo-123",
    ]);
  });

  it("Deve usar summary e publishedAt nulos quando ausentes", async () => {
    // Arrange
    const fetchJson = vi
      .fn()
      .mockResolvedValue([article({ description: null, published_at: null })]);

    // Act
    const items = await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(items[0].summary).toBeNull();
    expect(items[0].publishedAt).toBeNull();
  });

  it("Deve descartar entradas não-objeto quando a lista contém null/strings", async () => {
    // Arrange: a null and a string among valid articles must not throw.
    const fetchJson = vi
      .fn()
      .mockResolvedValue([null, "not-an-object", article()]);

    // Act
    const items = await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://dev.to/autor/um-artigo-123",
    ]);
  });

  it("Deve retornar vazio quando a resposta não é uma lista", async () => {
    // Arrange: dev.to returns an error object instead of an array.
    const fetchJson = vi.fn().mockResolvedValue({ error: "rate limited" });

    // Act
    const items = await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(items).toEqual([]);
  });

  it("Deve descartar artigos abaixo do piso de reações", async () => {
    // Arrange: one popular, one below the reactions floor.
    const fetchJson = vi.fn().mockResolvedValue([
      article(),
      article({
        url: "https://dev.to/x/pouco-reagido-9",
        positive_reactions_count: 3,
      }),
    ]);

    // Act
    const items = await fetchDevtoItems(
      { ...CONFIG, minReactions: 25 },
      fetchJson,
    );

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://dev.to/autor/um-artigo-123",
    ]);
  });

  it("Deve usar public_reactions_count quando positive_reactions_count falta", async () => {
    // Arrange: no positive_reactions_count, but public count clears the floor.
    const fetchJson = vi.fn().mockResolvedValue([
      article({
        positive_reactions_count: undefined,
        public_reactions_count: 40,
      }),
    ]);

    // Act
    const items = await fetchDevtoItems(
      { ...CONFIG, minReactions: 25 },
      fetchJson,
    );

    // Assert
    expect(items).toHaveLength(1);
  });

  it("Deve descartar artigos abaixo do piso de tempo de leitura", async () => {
    // Arrange: one deep, one short read.
    const fetchJson = vi.fn().mockResolvedValue([
      article(),
      article({
        url: "https://dev.to/x/post-curto-9",
        reading_time_minutes: 1,
      }),
    ]);

    // Act
    const items = await fetchDevtoItems(
      { ...CONFIG, minReadingMinutes: 4 },
      fetchJson,
    );

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://dev.to/autor/um-artigo-123",
    ]);
  });

  it("Deve descartar artigos com uma tag da blocklist", async () => {
    // Arrange: one clean, one carrying an opinion tag.
    const fetchJson = vi.fn().mockResolvedValue([
      article(),
      article({
        url: "https://dev.to/x/desabafo-9",
        tag_list: ["javascript", "Watercooler"],
      }),
    ]);

    // Act: exclusion is case-insensitive.
    const items = await fetchDevtoItems(
      { ...CONFIG, tagsExclude: ["watercooler"] },
      fetchJson,
    );

    // Assert
    expect(items.map((i) => i.sourceUrl)).toEqual([
      "https://dev.to/autor/um-artigo-123",
    ]);
  });

  it("Deve manter todos os artigos quando nenhum piso é configurado", async () => {
    // Arrange: a low-engagement article passes without floors.
    const fetchJson = vi
      .fn()
      .mockResolvedValue([
        article({ positive_reactions_count: 0, reading_time_minutes: 1 }),
      ]);

    // Act
    const items = await fetchDevtoItems(CONFIG, fetchJson);

    // Assert
    expect(items).toHaveLength(1);
  });
});

describe("Dada a fonte dev.to como ItemSource", () => {
  it("Deve expor um label e delegar o discover ao fetchDevtoItems quando construída via devtoSource", async () => {
    // Arrange
    const fetchJson = vi.fn().mockResolvedValue([article()]);
    const source = devtoSource({ tag: "rust" }, fetchJson);

    // Act
    const items = await source.discover();

    // Assert
    expect(source.label).toContain("dev.to");
    expect(source.label).toContain("rust");
    expect(items).toHaveLength(1);
  });
});
