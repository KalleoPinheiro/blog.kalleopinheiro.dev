import { describe, expect, it } from "vitest";
import {
  buildProposalPrompt,
  parseProposalDraft,
} from "../../../routines/lib/ideate-prompt";
import type { RawItem } from "../../../routines/lib/routines-client";

const RAW_ITEM: RawItem = {
  id: "11111111-1111-4111-8111-111111111111",
  sourceType: "rss",
  sourceUrl: "https://example.com/post",
  title: "Servidores de IA na borda",
  summary: "Como rodar modelos na edge",
  publishedAt: "2026-06-01T00:00:00.000Z",
  tags: ["ia", "edge"],
  status: "queued",
  createdAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
};

describe("Dada a construção do prompt de ideação", () => {
  it("Deve incluir título, URL, resumo e tags do item no prompt do usuário", () => {
    // Arrange / Act
    const { user } = buildProposalPrompt(RAW_ITEM);

    // Assert
    expect(user).toContain("Servidores de IA na borda");
    expect(user).toContain("https://example.com/post");
    expect(user).toContain("Como rodar modelos na edge");
    expect(user).toContain("ia, edge");
  });

  it("Deve instruir uma releitura do artigo fonte em pt-BR (spec 008 §4)", () => {
    // Arrange / Act
    const { system } = buildProposalPrompt(RAW_ITEM);

    // Assert: the proposal is a retelling angle for the source article —
    // written in pt-BR, neither an unrelated idea nor a raw summary.
    expect(system).toContain("pt-BR");
    expect(system.toLowerCase()).toContain("retell");
    expect(system.toLowerCase()).toContain("source");
  });

  it("Deve exigir uma seção final de crédito à fonte no outline", () => {
    // Arrange / Act
    const { system } = buildProposalPrompt(RAW_ITEM);

    // Assert
    expect(system).toContain("Fonte");
    expect(system.toLowerCase()).toContain("credit");
  });

  it("Deve indicar resumo ausente e tags vazias quando faltam", () => {
    // Arrange
    const bare: RawItem = { ...RAW_ITEM, summary: null, tags: [] };

    // Act
    const { user } = buildProposalPrompt(bare);

    // Assert
    expect(user).toContain("(none provided)");
    expect(user).toContain("Tags: none");
  });
});

describe("Dada a validação do draft de proposta", () => {
  it("Deve aceitar um draft válido com outline de duas seções", () => {
    // Arrange
    const draft = {
      title: "Edge AI na prática",
      angle: "Lições de produção",
      targetAudience: "Engenheiros de plataforma",
      outline: ["Por que edge", "Arquitetura"],
    };

    // Act & Assert
    expect(parseProposalDraft(draft)).toEqual(draft);
  });

  it("Deve lançar quando o outline tem menos de duas seções", () => {
    // Arrange
    const draft = {
      title: "X",
      angle: "Y",
      targetAudience: "Z",
      outline: ["só uma"],
    };

    // Act & Assert
    expect(() => parseProposalDraft(draft)).toThrow();
  });
});
