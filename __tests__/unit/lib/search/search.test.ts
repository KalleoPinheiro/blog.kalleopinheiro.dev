import { describe, expect, it } from "vitest";
import type { PostDocument } from "@/lib/content/load";
import { toSearchDocuments } from "@/lib/search/documents";
import { searchDocuments } from "@/lib/search/query";
import { bodyExcerpt, highlightParts } from "@/lib/search/text";

function post(overrides: Partial<PostDocument> = {}): PostDocument {
  return {
    title: "Configuração de cache",
    slug: "configuracao-de-cache",
    date: "2026-05-12",
    status: "published",
    category: "dev",
    tags: ["React"],
    excerpt: "Um resumo sobre configuração de cache no cliente.",
    lang: "pt-BR",
    body: "O corpo fala de configuração sem repetir o título inteiro.",
    toc: [],
    readMin: 1,
    dateLabel: "12 Mai 2026",
    file: "2026-05-12-configuracao-de-cache.mdx",
    ...overrides,
  };
}

describe("Dado o índice de busca", () => {
  it("Deve achar um post com acento a partir da busca sem acento", () => {
    const documents = toSearchDocuments([post()]);

    const hits = searchDocuments(documents, "configuracao");

    expect(hits.map((hit) => hit.slug)).toEqual(["configuracao-de-cache"]);
  });

  it("Deve achar a forma acentuada a partir do texto sem acento no índice", () => {
    const documents = toSearchDocuments([
      post({
        title: "Cache no cliente",
        excerpt: "Como guardar a configuracao local.",
        body: "Nada de acento aqui.",
      }),
    ]);

    const hits = searchDocuments(documents, "configuração");

    expect(hits).toHaveLength(1);
  });

  it("Deve excluir rascunhos do índice", () => {
    const documents = toSearchDocuments([
      post(),
      post({
        status: "draft",
        slug: "rascunho-oculto",
        title: "Rascunho secreto",
        excerpt: "Não indexar.",
      }),
    ]);

    expect(documents.map((document) => document.slug)).toEqual([
      "configuracao-de-cache",
    ]);
    expect(searchDocuments(documents, "secreto")).toEqual([]);
  });

  it("Deve não retornar resultados quando nada casa", () => {
    const documents = toSearchDocuments([post()]);

    expect(searchDocuments(documents, "zzzzinexistente")).toEqual([]);
    expect(searchDocuments(documents, "   ")).toEqual([]);
  });

  it("Deve ordenar do mais novo para o mais antigo e cortar o corpo", () => {
    const documents = toSearchDocuments([
      post({ date: "2026-01-01", slug: "antigo", title: "Antigo" }),
      post({ date: "2026-06-01", slug: "novo", title: "Novo" }),
      post({ date: "2026-06-01", slug: "novo-b", title: "Novo B" }),
    ]);
    expect(documents.map((document) => document.slug).slice(0, 2)).toEqual([
      "novo",
      "novo-b",
    ]);

    const excerpt = bodyExcerpt("```tsx\nsegredo\n``` palavra ".repeat(80), 40);
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerpt).not.toContain("segredo");
  });

  it("Deve marcar o trecho que casa, ignorando acento", () => {
    const parts = highlightParts("Configuração de cache", "configuracao");

    expect(
      parts.some((part) => part.match && part.text === "Configuração"),
    ).toBe(true);
    expect(parts.some((part) => part.text === "cache" && part.match)).toBe(
      false,
    );
    expect(highlightParts("Cache", "   ")).toEqual([
      { text: "Cache", match: false },
    ]);
    expect(
      highlightParts("con", "configuracao").some((part) => part.match),
    ).toBe(true);
  });
});
