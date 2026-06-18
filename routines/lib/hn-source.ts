import { createRawItemSchema } from "@/modules/curation/domain/raw-item.schema";
import type { RawItemPayload } from "./routines-client";
import type { ItemSource } from "./source";

/** Fetches and JSON-parses a URL; injectable so the mapping is unit-tested. */
export type JsonFetcher = (url: string) => Promise<unknown>;

/** A configured Hacker News query against the Algolia HN Search API. */
export interface HackerNewsConfig {
  /**
   * Optional topic search. Omitted → the current **front page** (top stories),
   * which is the simplest high-value signal. When set, searches stories by
   * relevance for the query.
   */
  readonly query?: string;
  /** Hits to request (Algolia caps at 1000; default 30). */
  readonly hitsPerPage?: number;
  /** Optional popularity floor — only stories with at least this many points. */
  readonly minPoints?: number;
}

const HN_SEARCH_URL = "https://hn.algolia.com/api/v1/search";
const DEFAULT_HITS_PER_PAGE = 30;

/** Builds the Algolia HN Search URL for a config. */
function buildUrl(config: HackerNewsConfig): string {
  const params = new URLSearchParams({
    hitsPerPage: String(config.hitsPerPage ?? DEFAULT_HITS_PER_PAGE),
  });
  if (config.query) {
    params.set("query", config.query);
    params.set("tags", "story");
  } else {
    // No query → the live front page (top-ranked stories right now).
    params.set("tags", "front_page");
  }
  if (typeof config.minPoints === "number" && config.minPoints > 0) {
    params.set("numericFilters", `points>=${config.minPoints}`);
  }
  return `${HN_SEARCH_URL}?${params.toString()}`;
}

/** Normalises an Algolia `created_at` to an ISO-8601 string, or `null`. */
function toIsoDate(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** Algolia wraps results as `{ hits: [...] }`; anything else yields no hits. */
function extractHits(body: unknown): unknown[] {
  if (typeof body !== "object" || body === null) {
    return [];
  }
  const hits = (body as { hits?: unknown }).hits;
  return Array.isArray(hits) ? hits : [];
}

/**
 * Fetches Hacker News stories and maps them to {@link RawItemPayload}s
 * (Phase D). The network call is injected (`fetchJson`) so the mapping is
 * unit-tested without hitting the wire. Story hits without a link (Ask/Show HN
 * text posts) have an empty `url` and fail the server schema, so they are
 * dropped rather than aborting the source — mirroring `devto-source`.
 */
export async function fetchHackerNewsItems(
  config: HackerNewsConfig,
  fetchJson: JsonFetcher,
): Promise<RawItemPayload[]> {
  const hits = extractHits(await fetchJson(buildUrl(config)));

  const items: RawItemPayload[] = [];
  for (const entry of hits) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const candidate = {
      sourceType: "hackernews" as const,
      sourceUrl: typeof record.url === "string" ? record.url : "",
      title: typeof record.title === "string" ? record.title : "",
      // HN stories link out; the discussion has no article summary or tags.
      summary: null,
      publishedAt: toIsoDate(record.created_at),
      tags: [] as string[],
    };

    const result = createRawItemSchema.safeParse(candidate);
    if (result.success) {
      items.push(result.data);
    }
  }
  return items;
}

/** Wraps a Hacker News query as an {@link ItemSource} for `runIngest`. */
export function hackerNewsSource(
  config: HackerNewsConfig,
  fetchJson: JsonFetcher,
): ItemSource {
  const scope = config.query
    ? `Hacker News (${config.query})`
    : "Hacker News (front page)";
  return {
    label: scope,
    discover: () => fetchHackerNewsItems(config, fetchJson),
  };
}
