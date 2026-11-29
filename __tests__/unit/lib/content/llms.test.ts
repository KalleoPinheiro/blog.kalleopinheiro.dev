import { describe, expect, it } from "vitest";
import { buildLlmsTxt } from "@/lib/content/llms";
import type { PostDocument } from "@/lib/content/load";
import { getAllPosts } from "@/lib/content/load";
import { site } from "@/lib/site";

const blog = {
  name: "blog.kalleopinheiro.com.br",
  description: "Notas curtas sobre engenharia.",
  url: "https://blog.kalleopinheiro.com.br",
};

function post(overrides: Partial<PostDocument> = {}): PostDocument {
  return {
    title: "Configuração de cache",
    slug: "configuracao-de-cache",
    date: "2026-05-12",
    status: "published",
    category: "dev",
    tags: ["React", "Cache"],
    excerpt:
      "O tema é cache de RSC. O ângulo é tratar a fronteira de serialização, não o SSR clássico.",
    lang: "pt-BR",
    body: "corpo",
    toc: [],
    readMin: 1,
    dateLabel: "12 Mai 2026",
    file: "2026-05-12-configuracao-de-cache.mdx",
    ...overrides,
  };
}

describe("Dado o llms.txt", () => {
  it("Deve seguir o formato v2.1 com H1, resumo, Base URL e a lista de posts", () => {
    const text = buildLlmsTxt([post()], blog);

    expect(text.startsWith("# blog.kalleopinheiro.com.br\n")).toBe(true);
    expect(text).toContain("> Notas curtas sobre engenharia.");
    expect(text).toContain("Base URL: https://blog.kalleopinheiro.com.br/");
    expect(text).toContain(
      "- [Configuração de cache](/posts/configuracao-de-cache): 2026-05-12. Tags: React, Cache. O tema é cache de RSC. O ângulo é tratar a fronteira de serialização, não o SSR clássico.",
    );
  });

  it("Deve ordenar do mais novo para o mais antigo e limpar a URL", () => {
    const text = buildLlmsTxt(
      [
        post({ date: "2026-01-01", slug: "antigo", title: "Antigo [v1]" }),
        post({ date: "2026-08-01", slug: "novo", title: "Novo" }),
      ],
      { ...blog, url: "https://blog.kalleopinheiro.com.br/" },
    );
    const novo = text.indexOf("/posts/novo");
    const antigo = text.indexOf("/posts/antigo");
    expect(novo).toBeGreaterThan(-1);
    expect(novo).toBeLessThan(antigo);
    expect(text).toContain("[Antigo v1]");
    expect(text).toContain("Base URL: https://blog.kalleopinheiro.com.br/");
  });

  it("Deve omitir rascunhos mesmo quando eles estão no conjunto", () => {
    const text = buildLlmsTxt(
      [post({ status: "draft", slug: "rascunho-oculto", title: "Rascunho" })],
      blog,
    );

    expect(text).not.toContain("rascunho-oculto");
    expect(text).not.toContain("Rascunho");
    expect(text).not.toContain("- [");
  });

  it("Deve listar o post publicado do repositório e deixar o rascunho de fora", () => {
    const text = buildLlmsTxt(getAllPosts(), site);

    expect(text).toContain("# blog.kalleopinheiro.com.br");
    expect(text).toContain("Base URL: https://blog.kalleopinheiro.com.br/");
    expect(text).toContain("/posts/rsc-mental-model");
    expect(text).toContain("fronteira");
    expect(text).not.toContain("rascunho-oculto");
    expect(text).not.toContain("não deve aparecer");
  });
});
