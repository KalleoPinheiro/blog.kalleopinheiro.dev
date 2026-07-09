import { describe, expect, it, vi } from "vitest";
import {
  createTokenBudget,
  type TokenUsage,
} from "../../../routines/lib/budget";
import type {
  DraftWrite,
  EnrichInput,
} from "../../../routines/lib/enrich-prompt";
import type {
  Proposal,
  RawItem,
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

const NO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0 };

/** Wraps the write + reported token usage the generator now returns. */
function generated(usage: TokenUsage = NO_USAGE) {
  return { value: WRITE, usage };
}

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

/** The raw item behind the proposals' `rawItemId` fixture. */
function rawItemFixture(): RawItem {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    sourceType: "rss",
    sourceUrl: "https://example.com/artigo",
    title: "Artigo original",
    summary: null,
    publishedAt: null,
    tags: [],
    status: "ideated",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  };
}

/** Builds a client whose ingest/proposal-write methods are unused here. */
function clientWith(
  listProposals: RoutinesClient["listProposals"],
  submitDraft: RoutinesClient["submitDraft"],
  getRawItem: RoutinesClient["getRawItem"] = vi
    .fn<RoutinesClient["getRawItem"]>()
    .mockResolvedValue(null),
): RoutinesClient {
  return {
    ingestRawItem: vi.fn(),
    listRawItems: vi.fn(),
    getRawItem,
    submitProposal: vi.fn(),
    listProposals,
    submitDraft,
    reportRun: vi.fn(),
    submitDigest: vi.fn(),
  };
}

describe("Dada a orquestração do Enrich", () => {
  it("Deve escrever e submeter um draft por proposta quando há aprovadas", async () => {
    // Arrange
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([proposal("a"), proposal("b")]);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));
    const generate = vi.fn().mockResolvedValue(generated());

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
      inputTokens: 0,
      outputTokens: 0,
      budgetExhausted: false,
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
      generate: vi.fn().mockResolvedValue(generated()),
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
      .mockResolvedValueOnce(generated());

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
      generate: vi.fn().mockResolvedValue(generated()),
      limit: 2,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ approved: 4, processed: 2, created: 2 });
  });

  it("Deve parar e somar tokens quando o orçamento se esgota", async () => {
    // Arrange: 3 proposals, but the first write already spends the budget.
    const approved = [proposal("a"), proposal("b"), proposal("c")];
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue(approved);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));
    const generate = vi
      .fn()
      .mockResolvedValue(generated({ inputTokens: 5000, outputTokens: 6000 }));

    // Act: concurrency 1 keeps this deterministic — the budget-stop check
    // (not the concurrency pool) is what this test exercises.
    const summary = await runEnrich({
      client: clientWith(listProposals, submitDraft),
      generate,
      budget: createTokenBudget(10000),
      concurrency: 1,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({
      processed: 1,
      created: 1,
      budgetExhausted: true,
      inputTokens: 5000,
      outputTokens: 6000,
    });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("Deve não chamar o modelo quando o orçamento já está esgotado na entrada", async () => {
    // Arrange: a budget exhausted before the run even starts.
    const budget = createTokenBudget(10000);
    budget.add({ inputTokens: 20000, outputTokens: 0 });
    const submitDraft = vi.fn<RoutinesClient["submitDraft"]>();
    const generate = vi.fn();

    // Act
    const summary = await runEnrich({
      client: clientWith(
        vi.fn().mockResolvedValue([proposal("a")]),
        submitDraft,
      ),
      generate,
      budget,
      logger: silentLogger,
    });

    // Assert: no paid call was made.
    expect(generate).not.toHaveBeenCalled();
    expect(submitDraft).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ processed: 0, budgetExhausted: true });
  });

  it("Deve funcionar quando nenhum logger é injetado (usa o noop)", async () => {
    // Arrange
    const client = clientWith(
      vi.fn().mockResolvedValue([proposal("a")]),
      vi.fn().mockRejectedValue(new Error("boom")),
    );

    // Act
    const summary = await runEnrich({
      client,
      generate: vi.fn().mockResolvedValue(generated()),
    });

    // Assert: the failure is swallowed by the noop logger, not rethrown
    expect(summary.failed).toBe(1);
    expect(DEFAULT_ENRICH_LIMIT).toBeGreaterThan(0);
  });

  it("Deve resolver a fonte e passar o artigo extraído ao gerador (spec 008 §5)", async () => {
    // Arrange
    const getRawItem = vi
      .fn<RoutinesClient["getRawItem"]>()
      .mockResolvedValue(rawItemFixture());
    const fetchArticle = vi
      .fn()
      .mockResolvedValue({ text: "Texto do artigo.", truncated: false });
    const generate = vi.fn().mockResolvedValue(generated());
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));

    // Act
    await runEnrich({
      client: clientWith(
        vi.fn().mockResolvedValue([proposal("a")]),
        submitDraft,
        getRawItem,
      ),
      generate,
      fetchArticle,
      logger: silentLogger,
    });

    // Assert
    expect(getRawItem).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(fetchArticle).toHaveBeenCalledWith("https://example.com/artigo");
    const [input] = generate.mock.calls[0] as [EnrichInput];
    expect(input.sourceUrl).toBe("https://example.com/artigo");
    expect(input.article).toEqual({
      text: "Texto do artigo.",
      truncated: false,
    });
  });

  it("Deve prosseguir só com a proposta quando a busca do raw item falha", async () => {
    // Arrange: the lookup rejects — the item must still be written.
    const getRawItem = vi
      .fn<RoutinesClient["getRawItem"]>()
      .mockRejectedValue(new Error("api down"));
    const fetchArticle = vi.fn();
    const generate = vi.fn().mockResolvedValue(generated());

    // Act
    const summary = await runEnrich({
      client: clientWith(
        vi.fn().mockResolvedValue([proposal("a")]),
        vi
          .fn<RoutinesClient["submitDraft"]>()
          .mockResolvedValue(draftResult({ created: true })),
        getRawItem,
      ),
      generate,
      fetchArticle,
      logger: silentLogger,
    });

    // Assert: no fetch without a URL, and the write degraded to nulls.
    expect(fetchArticle).not.toHaveBeenCalled();
    const [input] = generate.mock.calls[0] as [EnrichInput];
    expect(input.sourceUrl).toBeNull();
    expect(input.article).toBeNull();
    expect(summary).toMatchObject({ created: 1, failed: 0 });
  });

  it("Deve não buscar o raw item quando a proposta não tem rawItemId", async () => {
    // Arrange
    const getRawItem = vi.fn<RoutinesClient["getRawItem"]>();
    const orphan: Proposal = { ...proposal("a"), rawItemId: null };
    const generate = vi.fn().mockResolvedValue(generated());

    // Act
    await runEnrich({
      client: clientWith(
        vi.fn().mockResolvedValue([orphan]),
        vi
          .fn<RoutinesClient["submitDraft"]>()
          .mockResolvedValue(draftResult({ created: true })),
        getRawItem,
      ),
      generate,
      logger: silentLogger,
    });

    // Assert
    expect(getRawItem).not.toHaveBeenCalled();
    const [input] = generate.mock.calls[0] as [EnrichInput];
    expect(input.sourceUrl).toBeNull();
  });

  it("Deve manter o artigo nulo quando o fetch do artigo retorna null", async () => {
    // Arrange: extraction failed (paywall/timeout) → null, never a throw.
    const generate = vi.fn().mockResolvedValue(generated());

    // Act
    const summary = await runEnrich({
      client: clientWith(
        vi.fn().mockResolvedValue([proposal("a")]),
        vi
          .fn<RoutinesClient["submitDraft"]>()
          .mockResolvedValue(draftResult({ created: true })),
        vi
          .fn<RoutinesClient["getRawItem"]>()
          .mockResolvedValue(rawItemFixture()),
      ),
      generate,
      fetchArticle: vi.fn().mockResolvedValue(null),
      logger: silentLogger,
    });

    // Assert: URL still known for the citation; text absent.
    const [input] = generate.mock.calls[0] as [EnrichInput];
    expect(input.sourceUrl).toBe("https://example.com/artigo");
    expect(input.article).toBeNull();
    expect(summary).toMatchObject({ created: 1, failed: 0 });
  });

  it("Deve processar propostas em paralelo, respeitando o limite de concorrência (P4, Fase 12)", async () => {
    // Arrange: 6 approved proposals, concurrency capped at 2.
    const approved = Array.from({ length: 6 }, (_, i) => proposal(`p-${i}`));
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue(approved);
    const submitDraft = vi
      .fn<RoutinesClient["submitDraft"]>()
      .mockResolvedValue(draftResult({ created: true }));
    let inFlight = 0;
    let maxInFlight = 0;
    const generate = vi.fn(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 0));
      inFlight -= 1;
      return generated();
    });

    // Act
    const summary = await runEnrich({
      client: clientWith(listProposals, submitDraft),
      generate,
      limit: 6,
      concurrency: 2,
      logger: silentLogger,
    });

    // Assert: never more than 2 in flight, but more than 1 at some point.
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(maxInFlight).toBeGreaterThan(1);
    expect(summary.processed).toBe(6);
  });
});
