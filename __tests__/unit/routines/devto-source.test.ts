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
