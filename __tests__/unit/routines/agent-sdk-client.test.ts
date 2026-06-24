import { describe, expect, it } from "vitest";
import {
  type AgentQueryOptions,
  type AgentResultMessage,
  collectStructuredResult,
  runStructuredQuery,
} from "../../../routines/lib/agent-sdk-client";

/** Builds an async iterable from a fixed list of SDK-shaped messages. */
async function* streamOf(
  messages: readonly AgentResultMessage[],
): AsyncIterable<AgentResultMessage> {
  for (const message of messages) {
    yield message;
  }
}

describe("Dada a coleta do resultado estruturado do Agent SDK", () => {
  it("Deve retornar o structured_output e o uso de tokens quando o run conclui com sucesso", async () => {
    // Arrange
    const stream = streamOf([
      { type: "assistant" },
      {
        type: "result",
        subtype: "success",
        structured_output: { ok: true },
        usage: { input_tokens: 120, output_tokens: 80 },
      },
    ]);

    // Act
    const { output, usage } = await collectStructuredResult(stream);

    // Assert
    expect(output).toEqual({ ok: true });
    expect(usage).toEqual({ inputTokens: 120, outputTokens: 80 });
  });

  it("Deve lançar com os erros do SDK quando o subtype não é success", async () => {
    // Arrange
    const stream = streamOf([
      {
        type: "result",
        subtype: "error_max_turns",
        errors: ["atingiu o limite de turnos"],
        usage: { input_tokens: 10, output_tokens: 0 },
      },
    ]);

    // Act & Assert
    await expect(collectStructuredResult(stream)).rejects.toThrow(
      /atingiu o limite de turnos/,
    );
  });

  it("Deve lançar quando o stream termina sem uma mensagem result", async () => {
    // Arrange
    const stream = streamOf([{ type: "assistant" }, { type: "system" }]);

    // Act & Assert
    await expect(collectStructuredResult(stream)).rejects.toThrow(
      /without a result/,
    );
  });
});

describe("Dada a execução de uma query estruturada isolada", () => {
  it("Deve repassar prompt, model, systemPrompt e outputFormat e rodar sem tools/settings", async () => {
    // Arrange
    let captured: { prompt: string; options: AgentQueryOptions } | undefined;
    const query = (args: { prompt: string; options: AgentQueryOptions }) => {
      captured = args;
      return streamOf([
        {
          type: "result",
          subtype: "success",
          structured_output: { value: 42 },
          usage: { input_tokens: 7, output_tokens: 3 },
        },
      ]);
    };

    // Act
    const { output, usage } = await runStructuredQuery(query, {
      model: "claude-opus-4-8",
      prompt: { system: "instruções de sistema", user: "pergunta do usuário" },
      schema: { type: "object" },
    });

    // Assert
    expect(output).toEqual({ value: 42 });
    expect(usage).toEqual({ inputTokens: 7, outputTokens: 3 });
    expect(captured?.prompt).toBe("pergunta do usuário");
    expect(captured?.options.model).toBe("claude-opus-4-8");
    expect(captured?.options.systemPrompt).toBe("instruções de sistema");
    expect(captured?.options.outputFormat).toEqual({
      type: "json_schema",
      schema: { type: "object" },
    });
    // Isolated run: no tools, no filesystem settings leaking into the routine.
    expect(captured?.options.allowedTools).toEqual([]);
    expect(captured?.options.settingSources).toEqual([]);
    expect(captured?.options.maxTurns).toBeGreaterThan(0);
  });
});
