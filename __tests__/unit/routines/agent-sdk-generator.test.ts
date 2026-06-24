import { describe, expect, it } from "vitest";
import type {
  AgentQueryOptions,
  AgentResultMessage,
} from "../../../routines/lib/agent-sdk-client";
import { createAgentProposalGenerator } from "../../../routines/lib/agent-sdk-generator";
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

const VALID_DRAFT = {
  title: "Edge AI na prática",
  angle: "Lições de produção",
  targetAudience: "Engenheiros de plataforma",
  outline: ["Por que edge", "Arquitetura"],
};

/** Builds an async iterable from a single success message carrying `output`. */
function successStream(output: unknown): AsyncIterable<AgentResultMessage> {
  return (async function* () {
    yield {
      type: "result",
      subtype: "success",
      structured_output: output,
      usage: { input_tokens: 200, output_tokens: 100 },
    } satisfies AgentResultMessage;
  })();
}

describe("Dado o gerador de propostas via Agent SDK", () => {
  it("Deve enviar o prompt de ideação e retornar o draft validado com uso de tokens", async () => {
    // Arrange
    let captured: { prompt: string; options: AgentQueryOptions } | undefined;
    const generate = createAgentProposalGenerator({
      model: "claude-opus-4-8",
      query: (args) => {
        captured = args;
        return successStream(VALID_DRAFT);
      },
    });

    // Act
    const result = await generate(RAW_ITEM);

    // Assert
    expect(result.value).toEqual(VALID_DRAFT);
    expect(result.usage).toEqual({ inputTokens: 200, outputTokens: 100 });
    expect(captured?.prompt).toContain("Servidores de IA na borda");
    expect(captured?.options.systemPrompt).toContain("content strategist");
    expect(captured?.options.outputFormat.type).toBe("json_schema");
  });

  it("Deve rejeitar quando o structured_output não satisfaz o schema da proposta", async () => {
    // Arrange — outline com uma única seção viola o min(2) do schema.
    const generate = createAgentProposalGenerator({
      model: "claude-opus-4-8",
      query: () => successStream({ ...VALID_DRAFT, outline: ["só uma"] }),
    });

    // Act & Assert
    await expect(generate(RAW_ITEM)).rejects.toThrow();
  });
});
