import { describe, expect, it, vi } from "vitest";
import type { DraftWrite } from "../../../routines/lib/enrich-prompt";
import type {
  Proposal,
  RoutinesClient,
  SubmitDraftResult,
} from "../../../routines/lib/routines-client";
import {
  DEFAULT_ENRICH_LIMIT,
  runEnrich,
} from "../../../routines/lib/run-enrich";

const silentLogger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

const WRITE: DraftWrite = {
  title: "Título completo",
  content: "# Corpo\n\nTexto.",
  excerpt: "Resumo.",
  tags: ["ia"],
  category: "Engenharia",
  coverImagePrompt: null,
};

function proposal(id: string): Proposal {
  return {
    id,
    rawItemId: "11111111-1111-4111-8111-111111111111",
    title: `Proposta ${id}`,
    angle: "Ângulo",
    targetAudience: "Audiência",
    outline: ["A", "B"],
    status: "approved",
    revisionNotes: null,
    reviewedAt: "2026-06-01T00:00:00.000Z",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  };
}

function draftResult(overrides: Partial<SubmitDraftResult>): SubmitDraftResult {
  return {
    status: 201,
    created: true,
    conflict: false,
    data: {},
    ...overrides,
  };
}

/** Builds a client whose ingest/proposal-write methods are unused here. */
function clientWith(
  listProposals: RoutinesClient["listProposals"],
  submitDraft: RoutinesClient["submitDraft"],
): RoutinesClient {
  return {
    ingestRawItem: vi.fn(),
    listRawItems: vi.fn(),
    submitProposal: vi.fn(),
    listProposals,
    submitDraft,
  };
}

describe("Dada a orquestração do Enrich", () => {
  it("Deve escrever e submeter um draft por proposta aprovada", async () => {
    // Arrange
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([proposal("a"), proposal("b")]);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));
    const generate = vi.fn().mockResolvedValue(WRITE);

    // Act
    const summary = await runEnrich({
      client: clientWith(listProposals, submitDraft),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(listProposals).toHaveBeenCalledWith("approved");
    expect(submitDraft).toHaveBeenCalledWith(
      expect.objectContaining({ proposalId: "a", slug: "titulo-completo" }),
    );
    expect(summary).toEqual({
      approved: 2,
      processed: 2,
      created: 2,
      conflicts: 0,
      failed: 0,
    });
  });

  it("Deve contar conflict quando a proposta já foi consumida (409)", async () => {
    // Arrange
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([proposal("a")]);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: false, conflict: true }));

    // Act
    const summary = await runEnrich({
      client: clientWith(listProposals, submitDraft),
      generate: vi.fn().mockResolvedValue(WRITE),
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ created: 0, conflicts: 1, failed: 0 });
  });

  it("Deve contar falha e continuar quando a escrita lança", async () => {
    // Arrange
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([proposal("a"), proposal("b")]);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));
    const generate = vi
      .fn()
      .mockRejectedValueOnce(new Error("model down"))
      .mockResolvedValueOnce(WRITE);

    // Act
    const summary = await runEnrich({
      client: clientWith(listProposals, submitDraft),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ processed: 2, created: 1, failed: 1 });
    expect(submitDraft).toHaveBeenCalledTimes(1);
  });

  it("Deve respeitar o limite, processando apenas as primeiras propostas", async () => {
    // Arrange
    const approved = Array.from({ length: 4 }, (_, i) => proposal(`p-${i}`));
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue(approved);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));

    // Act
    const summary = await runEnrich({
      client: clientWith(listProposals, submitDraft),
      generate: vi.fn().mockResolvedValue(WRITE),
      limit: 2,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ approved: 4, processed: 2, created: 2 });
  });

  it("Deve funcionar sem logger injetado (usa o noop)", async () => {
    // Arrange
    const client = clientWith(
      vi.fn().mockResolvedValue([proposal("a")]),
      vi.fn().mockRejectedValue(new Error("boom")),
    );

    // Act
    const summary = await runEnrich({
      client,
      generate: vi.fn().mockResolvedValue(WRITE),
    });

    // Assert: the failure is swallowed by the noop logger, not rethrown
    expect(summary.failed).toBe(1);
    expect(DEFAULT_ENRICH_LIMIT).toBeGreaterThan(0);
  });
});
