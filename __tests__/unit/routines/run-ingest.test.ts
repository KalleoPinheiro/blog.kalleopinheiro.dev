import { describe, expect, it, vi } from "vitest";
import type {
  IngestRawItemResult,
  RawItemPayload,
  RoutinesClient,
} from "../../../routines/lib/routines-client";
import { runIngest } from "../../../routines/lib/run-ingest";
import type { ItemSource } from "../../../routines/lib/source";

const silentLogger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

/** A raw-item payload with a unique URL; only the fields the run touches matter. */
function payload(url: string): RawItemPayload {
  return {
    sourceType: "rss",
    sourceUrl: url,
    title: url,
    summary: null,
    publishedAt: null,
    tags: [],
  };
}

/** A source that yields the given payloads (or throws on discover). */
function sourceOf(label: string, items: RawItemPayload[] | Error): ItemSource {
  return {
    label,
    discover: vi.fn(async () => {
      if (items instanceof Error) {
        throw items;
      }
      return items;
    }),
  };
}

/** Wraps an ingest impl into a full client; the read methods are unused here. */
function clientWith(
  ingestRawItem: RoutinesClient["ingestRawItem"],
): RoutinesClient {
  return {
    ingestRawItem,
    listRawItems: vi.fn(),
    submitProposal: vi.fn(),
    listProposals: vi.fn(),
    submitDraft: vi.fn(),
    reportRun: vi.fn(),
  };
}

function result(overrides: Partial<IngestRawItemResult>): IngestRawItemResult {
  return {
    status: 201,
    created: true,
    deduplicated: false,
    data: {},
    ...overrides,
  };
}

describe("Dada a orquestração do Ingest", () => {
  it("Deve agregar created e deduplicated quando várias fontes retornam itens", async () => {
    // Arrange
    const sources = [
      sourceOf("a", [payload("https://a.dev/1"), payload("https://a.dev/2")]),
      sourceOf("b", [payload("https://b.dev/1")]),
    ];
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockResolvedValueOnce(result({ created: true }))
      .mockResolvedValueOnce(result({ created: false, deduplicated: true }))
      .mockResolvedValueOnce(result({ created: true }));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      sources,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toEqual({
      sources: 2,
      discovered: 3,
      created: 2,
      deduplicated: 1,
      failed: 0,
    });
  });

  it("Deve continuar e contar falha quando o discover de uma fonte lança", async () => {
    // Arrange
    const sources = [
      sourceOf("broken", new Error("network down")),
      sourceOf("ok", [payload("https://ok.dev/1")]),
    ];
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockResolvedValue(result({ created: true }));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      sources,
      logger: silentLogger,
    });

    // Assert
    expect(summary.failed).toBe(1);
    expect(summary.created).toBe(1);
    expect(summary.discovered).toBe(1);
  });

  it("Deve contar falha quando o envio de um item lança, sem abortar", async () => {
    // Arrange
    const sources = [
      sourceOf("a", [payload("https://a.dev/1"), payload("https://a.dev/2")]),
    ];
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(result({ created: true }));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      sources,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ created: 1, failed: 1, discovered: 2 });
  });

  it("Deve funcionar quando nenhum logger é injetado (usa o noop)", async () => {
    // Arrange
    const sources = [sourceOf("a", [payload("https://a.dev/1")])];
    const client = clientWith(
      vi.fn().mockResolvedValue(result({ created: true })),
    );

    // Act
    const summary = await runIngest({ client, sources });

    // Assert
    expect(summary.created).toBe(1);
  });

  it("Deve ingerir itens em paralelo, respeitando o limite de concorrência (P4, Fase 12)", async () => {
    // Arrange: 6 items from one source, concurrency capped at 2.
    const items = Array.from({ length: 6 }, (_, i) =>
      payload(`https://a.dev/${i}`),
    );
    const sources = [sourceOf("a", items)];
    let inFlight = 0;
    let maxInFlight = 0;
    const ingestRawItem = vi.fn(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 0));
      inFlight -= 1;
      return result({ created: true });
    });

    // Act
    const summary = await runIngest({
      client: clientWith(ingestRawItem),
      sources,
      concurrency: 2,
      logger: silentLogger,
    });

    // Assert: never more than 2 in flight, but more than 1 at some point.
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(maxInFlight).toBeGreaterThan(1);
    expect(summary.created).toBe(6);
  });

  it("Deve diferenciar created, deduplicated, e failed em resultados mistos", async () => {
    // Arrange
    const sources = [
      sourceOf("a", [
        payload("https://a.dev/1"),
        payload("https://a.dev/2"),
        payload("https://a.dev/3"),
      ]),
    ];
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockResolvedValueOnce(result({ created: true, deduplicated: false }))
      .mockResolvedValueOnce(result({ created: false, deduplicated: true }))
      .mockRejectedValueOnce(new Error("network error"));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      sources,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({
      created: 1,
      deduplicated: 1,
      failed: 1,
      discovered: 3,
    });
  });
});
