import { describe, expect, it, vi } from "vitest";
import type {
  IngestRawItemResult,
  RoutinesClient,
} from "../../../routines/lib/routines-client";
import type { RssFeed } from "../../../routines/lib/rss-source";
import { runIngest } from "../../../routines/lib/run-ingest";

/** Builds an RSS document with one `<item>` per provided link. */
function rssWith(links: string[]): string {
  const items = links
    .map((link) => `<item><title>${link}</title><link>${link}</link></item>`)
    .join("");
  return `<?xml version="1.0"?><rss version="2.0"><channel>${items}</channel></rss>`;
}

const silentLogger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };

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
  it("Deve agregar created e deduplicated em todos os feeds", async () => {
    // Arrange
    const feeds: RssFeed[] = [
      { url: "https://a.dev/feed" },
      { url: "https://b.dev/feed" },
    ];
    const fetchText = vi.fn(async (url: string) =>
      url.startsWith("https://a")
        ? rssWith(["https://a.dev/1", "https://a.dev/2"])
        : rssWith(["https://b.dev/1"]),
    );
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockResolvedValueOnce(result({ created: true }))
      .mockResolvedValueOnce(result({ created: false, deduplicated: true }))
      .mockResolvedValueOnce(result({ created: true }));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      feeds,
      fetchText,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toEqual({
      feeds: 2,
      discovered: 3,
      created: 2,
      deduplicated: 1,
      failed: 0,
    });
  });

  it("Deve continuar e contar falha quando o fetch de um feed lança", async () => {
    // Arrange
    const feeds: RssFeed[] = [
      { url: "https://broken.dev/feed" },
      { url: "https://ok.dev/feed" },
    ];
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes("broken")) {
        throw new Error("network down");
      }
      return rssWith(["https://ok.dev/1"]);
    });
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockResolvedValue(result({ created: true }));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      feeds,
      fetchText,
      logger: silentLogger,
    });

    // Assert
    expect(summary.failed).toBe(1);
    expect(summary.created).toBe(1);
    expect(summary.discovered).toBe(1);
  });

  it("Deve contar falha quando o envio de um item lança, sem abortar", async () => {
    // Arrange
    const feeds: RssFeed[] = [{ url: "https://a.dev/feed" }];
    const fetchText = vi.fn(async () =>
      rssWith(["https://a.dev/1", "https://a.dev/2"]),
    );
    const ingestRawItem = vi
      .fn<RoutinesClient["ingestRawItem"]>()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(result({ created: true }));
    const client = clientWith(ingestRawItem);

    // Act
    const summary = await runIngest({
      client,
      feeds,
      fetchText,
      logger: silentLogger,
    });

    // Assert
    expect(summary).toMatchObject({ created: 1, failed: 1, discovered: 2 });
  });

  it("Deve funcionar sem logger injetado (usa o noop)", async () => {
    // Arrange
    const feeds: RssFeed[] = [{ url: "https://a.dev/feed" }];
    const fetchText = vi.fn(async () => rssWith(["https://a.dev/1"]));
    const client = clientWith(
      vi.fn().mockResolvedValue(result({ created: true })),
    );

    // Act
    const summary = await runIngest({ client, feeds, fetchText });

    // Assert
    expect(summary.created).toBe(1);
  });
});
