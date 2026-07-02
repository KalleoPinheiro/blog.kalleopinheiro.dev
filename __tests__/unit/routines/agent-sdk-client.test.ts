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

  it("Deve lançar um erro específico quando o run conclui com sucesso sem structured_output", async () => {
    // Arrange — o modelo pode encerrar com resposta em texto puro; o SDK ainda
    // reporta subtype "success", mas sem structured_output.
    const stream = streamOf([
      {
        type: "result",
        subtype: "success",
        usage: { input_tokens: 10, output_tokens: 5 },
      },
    ]);

    // Act & Assert
    await expect(collectStructuredResult(stream)).rejects.toThrow(
      /without structured_output/,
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

  it("Deve remover a chave $schema do JSON schema antes de enviar ao SDK", async () => {
    // Arrange — z.toJSONSchema emite "$schema", que faz o CLI ignorar
    // silenciosamente o output format (run "success" sem structured_output).
    let captured: { prompt: string; options: AgentQueryOptions } | undefined;
    const query = (args: { prompt: string; options: AgentQueryOptions }) => {
      captured = args;
      return streamOf([
        {
          type: "result",
          subtype: "success",
          structured_output: { ok: true },
          usage: { input_tokens: 1, output_tokens: 1 },
        },
      ]);
    };

    // Act
    await runStructuredQuery(query, {
      model: "claude-opus-4-8",
      prompt: { system: "sistema", user: "usuário" },
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: { title: { type: "string" } },
      },
    });

    // Assert
    expect(captured?.options.outputFormat.schema).toEqual({
      type: "object",
      properties: { title: { type: "string" } },
    });
    expect(captured?.options.outputFormat.schema).not.toHaveProperty("$schema");
  });
});
