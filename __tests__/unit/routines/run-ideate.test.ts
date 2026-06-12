import { describe, expect, it, vi } from "vitest";
import type { ProposalDraft } from "../../../routines/lib/ideate-prompt";
import type {
  RawItem,
  RoutinesClient,
  SubmitProposalResult,
} from "../../../routines/lib/routines-client";
import {
  DEFAULT_IDEATE_LIMIT,
  runIdeate,
} from "../../../routines/lib/run-ideate";

const silentLogger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

const DRAFT: ProposalDraft = {
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Audiência",
  outline: ["A", "B"],
};

function rawItem(id: string): RawItem {
  return {
    id,
    sourceType: "rss",
    sourceUrl: `https://example.com/${id}`,
    title: `Item ${id}`,
    summary: null,
    publishedAt: null,
    tags: [],
    status: "queued",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  };
}

function submitResult(
  overrides: Partial<SubmitProposalResult>,
): SubmitProposalResult {
  return {
    status: 201,
    created: true,
    conflict: false,
    data: {},
    ...overrides,
  };
}

/** Builds a client whose ingest method is unused by the ideate flow. */
function clientWith(
  listRawItems: RoutinesClient["listRawItems"],
  submitProposal: RoutinesClient["submitProposal"],
): RoutinesClient {
  return {
    ingestRawItem: vi.fn(),
    listRawItems,
    submitProposal,
    listProposals: vi.fn(),
    submitDraft: vi.fn(),
  };
}

describe("Dada a orquestração do Ideate", () => {
  it("Deve gerar e submeter uma proposta por item da fila", async () => {
    // Arrange
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue([rawItem("a"), rawItem("b")]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));
    const generate = vi.fn().mockResolvedValue(DRAFT);

    // Act
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(listRawItems).toHaveBeenCalledWith("queued");
    expect(submitProposal).toHaveBeenCalledWith({ rawItemId: "a", ...DRAFT });
    expect(summary).toEqual({
      queued: 2,
      processed: 2,
      created: 2,
      conflicts: 0,
      failed: 0,
    });
  });

  it("Deve contar conflict quando o item já foi consumido (409)", async () => {
    // Arrange
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue([rawItem("a")]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: false, conflict: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate: vi.fn().mockResolvedValue(DRAFT),
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ created: 0, conflicts: 1, failed: 0 });
  });

  it("Deve contar falha e continuar quando a geração lança", async () => {
    // Arrange
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue([rawItem("a"), rawItem("b")]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));
    const generate = vi
      .fn()
      .mockRejectedValueOnce(new Error("model down"))
      .mockResolvedValueOnce(DRAFT);

    // Act
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ processed: 2, created: 1, failed: 1 });
    expect(submitProposal).toHaveBeenCalledTimes(1);
  });

  it("Deve respeitar o limite, processando apenas os primeiros itens", async () => {
    // Arrange
    const queued = Array.from({ length: 5 }, (_, i) => rawItem(`item-${i}`));
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue(queued);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate: vi.fn().mockResolvedValue(DRAFT),
      limit: 2,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ queued: 5, processed: 2, created: 2 });
  });

  it("Deve funcionar sem logger injetado (usa o noop)", async () => {
    // Arrange
    const client = clientWith(
      vi.fn().mockResolvedValue([rawItem("a")]),
      vi.fn().mockRejectedValue(new Error("boom")),
    );

    // Act
    const summary = await runIdeate({
      client,
      generate: vi.fn().mockResolvedValue(DRAFT),
    });

    // Assert: the failure is swallowed by the noop logger, not rethrown
    expect(summary.failed).toBe(1);
    expect(DEFAULT_IDEATE_LIMIT).toBeGreaterThan(0);
  });
});
