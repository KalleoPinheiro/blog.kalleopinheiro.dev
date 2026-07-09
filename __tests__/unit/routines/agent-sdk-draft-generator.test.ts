import { describe, expect, it } from "vitest";
import type {
  AgentQueryOptions,
  AgentResultMessage,
} from "../../../routines/lib/agent-sdk-client";
import { createAgentDraftGenerator } from "../../../routines/lib/agent-sdk-draft-generator";
import type { EnrichInput } from "../../../routines/lib/enrich-prompt";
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

const INPUT: EnrichInput = {
  proposal: PROPOSAL,
  sourceUrl: "https://example.com/edge-ai",
  article: { text: "O artigo explica IA na borda.", truncated: false },
};

const VALID_WRITE = {
  title: "Edge AI na prática",
  content: "# Edge AI\n\nUm post longo e detalhado...",
  excerpt: "Lições de rodar modelos na borda.",
  tags: ["ia", "edge"],
  category: "ia",
  coverImagePrompt: null,
};

/** Builds an async iterable from a single success message carrying `output`. */
function successStream(output: unknown): AsyncIterable<AgentResultMessage> {
  return (async function* () {
    yield {
      type: "result",
      subtype: "success",
      structured_output: output,
      usage: { input_tokens: 500, output_tokens: 4000 },
    } satisfies AgentResultMessage;
  })();
}

describe("Dado o gerador de drafts via Agent SDK", () => {
  it("Deve enviar o prompt de enriquecimento e retornar o draft validado com uso de tokens", async () => {
    // Arrange
    let captured: { prompt: string; options: AgentQueryOptions } | undefined;
    const generate = createAgentDraftGenerator({
      model: "claude-opus-4-8",
      query: (args) => {
        captured = args;
        return successStream(VALID_WRITE);
      },
    });

    // Act
    const result = await generate(INPUT);

    // Assert
    expect(result.value).toEqual(VALID_WRITE);
    expect(result.usage).toEqual({ inputTokens: 500, outputTokens: 4000 });
    expect(captured?.prompt).toContain("Edge AI");
    expect(captured?.prompt).toContain("O artigo explica IA na borda.");
    expect(captured?.options.systemPrompt).toContain("pt-BR");
    expect(captured?.options.outputFormat.type).toBe("json_schema");
  });

  it("Deve rejeitar quando o structured_output não satisfaz o schema do draft", async () => {
    // Arrange — content vazio viola o min(1) do schema.
    const generate = createAgentDraftGenerator({
      model: "claude-opus-4-8",
      query: () => successStream({ ...VALID_WRITE, content: "" }),
    });

    // Act & Assert
    await expect(generate(INPUT)).rejects.toThrow();
  });
});
