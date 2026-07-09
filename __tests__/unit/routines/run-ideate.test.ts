import { describe, expect, it, vi } from "vitest";
import {
  createTokenBudget,
  type TokenUsage,
} from "../../../routines/lib/budget";
import type { ProposalDraft } from "../../../routines/lib/ideate-prompt";
import type {
  Proposal,
  RawItem,
  RoutinesClient,
  SubmitProposalResult,
} from "../../../routines/lib/routines-client";
import {
  DEFAULT_DAILY_PROPOSAL_CAP,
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

const NO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0 };

/** Wraps the draft + reported token usage the generator now returns. */
function generated(usage: TokenUsage = NO_USAGE) {
  return { value: DRAFT, usage };
}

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
  listProposals: RoutinesClient["listProposals"] = vi
    .fn<RoutinesClient["listProposals"]>()
    .mockResolvedValue([]),
): RoutinesClient {
  return {
    ingestRawItem: vi.fn(),
    listRawItems,
    getRawItem: vi.fn(),
    submitProposal,
    listProposals,
    submitDraft: vi.fn(),
    reportRun: vi.fn(),
    submitDigest: vi.fn(),
  };
}

/** A persisted proposal fixture whose only relevant field is `createdAt`. */
function proposal(id: string, createdAt: string): Proposal {
  return {
    id,
    rawItemId: null,
    title: "Título",
    angle: "Ângulo",
    targetAudience: "Audiência",
    outline: ["A", "B"],
    status: "pending",
    revisionNotes: null,
    reviewedAt: null,
    createdAt,
    updatedAt: createdAt,
  };
}

describe("Dada a orquestração do Ideate", () => {
  it("Deve gerar e submeter uma proposta por item quando há fila", async () => {
    // Arrange
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue([rawItem("a"), rawItem("b")]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));
    const generate = vi.fn().mockResolvedValue(generated());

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
      inputTokens: 0,
      outputTokens: 0,
      budgetExhausted: false,
      // `data: {}` carries no proposal id, so nothing is collected here.
      createdProposals: [],
    });
  });

  it("Deve coletar id, título e fonte das propostas criadas para o digest (spec 008 §3)", async () => {
    // Arrange: the endpoint returns the created proposal in `data`.
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue([rawItem("a")]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(
        submitResult({ data: { id: "33333333-3333-4333-8333-333333333333" } }),
      );

    // Act
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate: vi.fn().mockResolvedValue(generated()),
      logger: silentLogger,
    });

    // Assert
    expect(summary.createdProposals).toEqual([
      {
        proposalId: "33333333-3333-4333-8333-333333333333",
        title: DRAFT.title,
        sourceUrl: "https://example.com/a",
      },
    ]);
  });

  it("Deve pular a entrada do digest (sem falhar) quando o envelope não traz o id", async () => {
    // Arrange: a malformed envelope must not fail the run nor the tally.
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ data: { unexpected: true } }));

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue([rawItem("a")]),
        submitProposal,
      ),
      generate: vi.fn().mockResolvedValue(generated()),
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ created: 1, createdProposals: [] });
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
      generate: vi.fn().mockResolvedValue(generated()),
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
      .mockResolvedValueOnce(generated());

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
      generate: vi.fn().mockResolvedValue(generated()),
      limit: 2,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ queued: 5, processed: 2, created: 2 });
  });

  it("Deve parar e somar tokens quando o orçamento se esgota", async () => {
    // Arrange: 3 items, but the first call already spends the whole budget.
    const queued = [rawItem("a"), rawItem("b"), rawItem("c")];
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue(queued);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));
    const generate = vi
      .fn()
      .mockResolvedValue(generated({ inputTokens: 60, outputTokens: 60 }));

    // Act: concurrency 1 keeps this deterministic — the budget-stop check
    // (not the concurrency pool) is what this test exercises.
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate,
      budget: createTokenBudget(100),
      concurrency: 1,
      logger: silentLogger,
    });

    // Assert: stopped after the first item, with usage tallied.
    expect(summary).toMatchObject({
      processed: 1,
      created: 1,
      budgetExhausted: true,
      inputTokens: 60,
      outputTokens: 60,
    });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("Deve não chamar o modelo quando o orçamento já está esgotado na entrada", async () => {
    // Arrange: a budget exhausted before the run even starts.
    const budget = createTokenBudget(100);
    budget.add({ inputTokens: 200, outputTokens: 0 });
    const submitProposal = vi.fn<RoutinesClient["submitProposal"]>();
    const generate = vi.fn();

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue([rawItem("a")]),
        submitProposal,
      ),
      generate,
      budget,
      logger: silentLogger,
    });

    // Assert: no paid call was made.
    expect(generate).not.toHaveBeenCalled();
    expect(submitProposal).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ processed: 0, budgetExhausted: true });
  });

  it("Deve funcionar quando nenhum logger é injetado (usa o noop)", async () => {
    // Arrange
    const client = clientWith(
      vi.fn().mockResolvedValue([rawItem("a")]),
      vi.fn().mockRejectedValue(new Error("boom")),
    );

    // Act
    const summary = await runIdeate({
      client,
      generate: vi.fn().mockResolvedValue(generated()),
    });

    // Assert: the failure is swallowed by the noop logger, not rethrown
    expect(summary.failed).toBe(1);
    expect(DEFAULT_IDEATE_LIMIT).toBeGreaterThan(0);
  });

  it("Deve processar itens em paralelo, respeitando o limite de concorrência (P4, Fase 12)", async () => {
    // Arrange: 6 queued items, concurrency capped at 2.
    const queued = Array.from({ length: 6 }, (_, i) => rawItem(`item-${i}`));
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue(queued);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));
    let inFlight = 0;
    let maxInFlight = 0;
    const generate = vi.fn(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 0));
      inFlight -= 1;
      return generated();
    });

    // Act: dailyCap 0 keeps the concurrency pool (not the daily cap) as the
    // behavior under test.
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate,
      limit: 6,
      dailyCap: 0,
      concurrency: 2,
      logger: silentLogger,
    });

    // Assert: never more than 2 in flight, but more than 1 at some point.
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(maxInFlight).toBeGreaterThan(1);
    expect(summary.processed).toBe(6);
  });
});

describe("Dado o cap diário de propostas (spec 008 §2)", () => {
  const NOW = () => new Date("2026-07-09T12:00:00.000Z");
  const TODAY = "2026-07-09T08:00:00.000Z";
  const YESTERDAY = "2026-07-08T23:59:59.000Z";

  function queuedItems(count: number): RawItem[] {
    return Array.from({ length: count }, (_, i) => rawItem(`item-${i}`));
  }

  it("Deve limitar ao cap diário quando nenhuma proposta foi criada hoje", async () => {
    // Arrange: 5 queued items, empty proposal history, default cap (3).
    const listRawItems = vi
      .fn<RoutinesClient["listRawItems"]>()
      .mockResolvedValue(queuedItems(5));
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(listRawItems, submitProposal),
      generate: vi.fn().mockResolvedValue(generated()),
      now: NOW,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({
      queued: 5,
      processed: DEFAULT_DAILY_PROPOSAL_CAP,
      created: DEFAULT_DAILY_PROPOSAL_CAP,
    });
  });

  it("Deve descontar as propostas já criadas hoje do limite diário", async () => {
    // Arrange: 2 of the day's 3 proposals already exist → room for 1.
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([proposal("p1", TODAY), proposal("p2", TODAY)]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue(queuedItems(5)),
        submitProposal,
        listProposals,
      ),
      generate: vi.fn().mockResolvedValue(generated()),
      now: NOW,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ processed: 1, created: 1 });
  });

  it("Deve encerrar sem processar quando o cap diário já foi atingido", async () => {
    // Arrange: 3 proposals already created today.
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([
        proposal("p1", TODAY),
        proposal("p2", TODAY),
        proposal("p3", TODAY),
      ]);
    const generate = vi.fn();
    const submitProposal = vi.fn<RoutinesClient["submitProposal"]>();

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue(queuedItems(5)),
        submitProposal,
        listProposals,
      ),
      generate,
      now: NOW,
      logger: silentLogger,
    });

    // Assert: no model call, no submission.
    expect(generate).not.toHaveBeenCalled();
    expect(submitProposal).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ queued: 5, processed: 0, created: 0 });
  });

  it("Deve ignorar propostas de dias anteriores na contagem", async () => {
    // Arrange: 3 proposals from yesterday must not consume today's cap.
    const listProposals = vi
      .fn<RoutinesClient["listProposals"]>()
      .mockResolvedValue([
        proposal("p1", YESTERDAY),
        proposal("p2", YESTERDAY),
        proposal("p3", YESTERDAY),
      ]);
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue(queuedItems(5)),
        submitProposal,
        listProposals,
      ),
      generate: vi.fn().mockResolvedValue(generated()),
      now: NOW,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ processed: 3, created: 3 });
  });

  it("Deve respeitar o menor entre o limite por run e o cap diário", async () => {
    // Arrange: per-run limit (2) is tighter than the remaining cap (3).
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue(queuedItems(5)),
        submitProposal,
      ),
      generate: vi.fn().mockResolvedValue(generated()),
      limit: 2,
      now: NOW,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ processed: 2, created: 2 });
  });

  it("Deve desabilitar o cap quando dailyCap é 0 (espelha o token budget)", async () => {
    // Arrange: cap disabled → only the per-run limit applies, and the
    // proposal history is not even queried.
    const listProposals = vi.fn<RoutinesClient["listProposals"]>();
    const submitProposal = vi
      .fn<RoutinesClient["submitProposal"]>()
      .mockResolvedValue(submitResult({ created: true }));

    // Act
    const summary = await runIdeate({
      client: clientWith(
        vi.fn().mockResolvedValue(queuedItems(5)),
        submitProposal,
        listProposals,
      ),
      generate: vi.fn().mockResolvedValue(generated()),
      dailyCap: 0,
      limit: 4,
      now: NOW,
      logger: silentLogger,
    });

    // Assert
    expect(listProposals).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ processed: 4, created: 4 });
  });
});
