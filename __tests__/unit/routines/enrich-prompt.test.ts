import { describe, expect, it } from "vitest";
import {
  buildDraftPrompt,
  type DraftWrite,
  type EnrichInput,
  parseDraftWrite,
  slugify,
  toDraftPayload,
} from "../../../routines/lib/enrich-prompt";
import type { Proposal } from "../../../routines/lib/routines-client";

const PROPOSAL: Proposal = {
  id: "22222222-2222-4222-8222-222222222222",
  rawItemId: "11111111-1111-4111-8111-111111111111",
  title: "Edge AI",
  angle: "Lições de produção",
  targetAudience: "Engenheiros de plataforma",
  outline: ["Por que edge", "Arquitetura"],
  status: "approved",
  revisionNotes: null,
  reviewedAt: "2026-06-01T00:00:00.000Z",
  createdAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
};

const WRITE: DraftWrite = {
  title: "Edge AI na Prática",
  content: "# Edge AI\n\nCorpo.",
  excerpt: "Um resumo.",
  tags: ["ia", "edge"],
  category: "ia",
  coverImagePrompt: "um data center na borda",
};

describe("Dada a slugificação do título", () => {
  it("Deve remover acentos e normalizar para kebab-case", () => {
    // Arrange / Act / Assert
    expect(slugify("Edge AI na Prática")).toBe("edge-ai-na-pratica");
  });

  it("Deve colapsar separadores e aparar hifens das pontas", () => {
    // Arrange / Act / Assert
    expect(slugify("  Olá,  Mundo!! ")).toBe("ola-mundo");
  });

  it("Deve usar o fallback 'post' quando nada imprimível resta", () => {
    // Arrange / Act / Assert
    expect(slugify("【】")).toBe("post");
  });
});

/** Convenience: an input with source URL and extracted article text. */
function inputWith(overrides: Partial<EnrichInput> = {}): EnrichInput {
  return {
    proposal: PROPOSAL,
    sourceUrl: "https://example.com/edge-ai",
    article: {
      text: "O artigo explica como rodar IA na borda.",
      truncated: false,
    },
    ...overrides,
  };
}

describe("Dada a construção do prompt de enriquecimento", () => {
  it("Deve incluir título, ângulo, audiência e o outline da proposta", () => {
    // Arrange / Act
    const { user } = buildDraftPrompt(inputWith());

    // Assert
    expect(user).toContain("Edge AI");
    expect(user).toContain("Lições de produção");
    expect(user).toContain("Engenheiros de plataforma");
    expect(user).toContain("- Por que edge");
    expect(user).toContain("- Arquitetura");
  });

  it("Deve instruir uma releitura em pt-BR com citação da fonte (spec 008 §4)", () => {
    // Arrange / Act
    const { system } = buildDraftPrompt(inputWith());

    // Assert
    expect(system).toContain("pt-BR");
    expect(system.toLowerCase()).toContain("retell");
    expect(system).toContain("Fonte");
    expect(system.toLowerCase()).toContain("own words");
  });

  it("Deve embutir o texto extraído do artigo fonte no prompt (spec 008 §5)", () => {
    // Arrange / Act
    const { user } = buildDraftPrompt(inputWith());

    // Assert
    expect(user).toContain("https://example.com/edge-ai");
    expect(user).toContain("O artigo explica como rodar IA na borda.");
    expect(user).not.toContain("truncated at the extraction cap");
  });

  it("Deve sinalizar truncamento quando o texto foi cortado no cap", () => {
    // Arrange / Act
    const { user } = buildDraftPrompt(
      inputWith({ article: { text: "Texto cortado", truncated: true } }),
    );

    // Assert
    expect(user).toContain("truncated at the extraction cap");
  });

  it("Deve instruir escrita a partir da proposta quando o artigo não pôde ser lido", () => {
    // Arrange: URL conhecida, extração falhou.
    const { user } = buildDraftPrompt(inputWith({ article: null }));

    // Assert: still credits the known source URL.
    expect(user).toContain("could not be fetched");
    expect(user).toContain("https://example.com/edge-ai");
  });

  it("Deve instruir escrita da proposta sozinha quando não há fonte conhecida", () => {
    // Arrange / Act
    const { user } = buildDraftPrompt(
      inputWith({ sourceUrl: null, article: null }),
    );

    // Assert
    expect(user).toContain("No source article is available");
  });

  it("Deve listar as categorias válidas no prompt", () => {
    // Arrange / Act
    const { system } = buildDraftPrompt(inputWith());

    // Assert
    for (const category of ["ia", "prompt", "dev", "arch", "ts"]) {
      expect(system).toContain(category);
    }
  });
});

describe("Dada a validação do draft escrito", () => {
  it("Deve aceitar um write válido", () => {
    // Arrange / Act / Assert
    expect(parseDraftWrite(WRITE)).toEqual(WRITE);
  });

  it("Deve lançar quando o conteúdo está vazio", () => {
    // Arrange
    const invalid = { ...WRITE, content: "" };

    // Act & Assert
    expect(() => parseDraftWrite(invalid)).toThrow();
  });

  it("Deve lançar quando a categoria não é uma das chaves de Post", () => {
    // Arrange — publish valida contra o enum de categorias do Post
    // (ia|prompt|dev|arch|ts); um valor livre falharia só na publicação.
    const invalid = { ...WRITE, category: "TypeScript" };

    // Act & Assert
    expect(() => parseDraftWrite(invalid)).toThrow();
  });

  it("Deve aceitar todas as chaves canônicas de categoria", () => {
    // Arrange / Act / Assert
    for (const category of ["ia", "prompt", "dev", "arch", "ts"]) {
      expect(parseDraftWrite({ ...WRITE, category })).toMatchObject({
        category,
      });
    }
  });
});

describe("Dada a composição do payload de draft", () => {
  it("Deve carregar o proposalId e derivar o slug do título escrito", () => {
    // Arrange / Act
    const payload = toDraftPayload(PROPOSAL, WRITE);

    // Assert
    expect(payload).toEqual({
      proposalId: PROPOSAL.id,
      slug: "edge-ai-na-pratica",
      title: WRITE.title,
      content: WRITE.content,
      excerpt: WRITE.excerpt,
      tags: WRITE.tags,
      category: WRITE.category,
      coverImagePrompt: WRITE.coverImagePrompt,
    });
  });
});
