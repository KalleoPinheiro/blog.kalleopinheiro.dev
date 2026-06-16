import { createRawItemSchema } from "@/modules/curation/domain/raw-item.schema";
import type { RawItemPayload } from "./routines-client";
import type { ItemSource } from "./source";

/** Fetches and JSON-parses a URL; injectable so the mapping is unit-tested. */
export type JsonFetcher = (url: string) => Promise<unknown>;

/** A configured dev.to query (`GET /api/articles`). */
export interface DevtoConfig {
  /** Optional tag filter; omitted → the global latest feed. */
  readonly tag?: string;
  /** Articles to request (dev.to caps `per_page` at 1000; default 30). */
  readonly perPage?: number;
}

const DEVTO_ARTICLES_URL = "https://dev.to/api/articles";
const DEFAULT_PER_PAGE = 30;

/** Builds the `/api/articles` query URL for a config. */
function buildUrl(config: DevtoConfig): string {
  const params = new URLSearchParams({
    per_page: String(config.perPage ?? DEFAULT_PER_PAGE),
  });
  if (config.tag) {
    params.set("tag", config.tag);
  }
  return `${DEVTO_ARTICLES_URL}?${params.toString()}`;
}

/** Normalises a dev.to `published_at` to an ISO-8601 string, or `null`. */
function toIsoDate(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** dev.to returns `tag_list` as an array of strings on the list endpoint. */
function toTags(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((tag): tag is string => typeof tag === "string")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

/**
 * Fetches dev.to articles and maps them to {@link RawItemPayload}s (Phase D).
 * The network call is injected (`fetchJson`) so the mapping is unit-tested
 * without hitting the wire. A non-array response (e.g. an error object) yields
 * an empty list, and entries that fail the server schema are dropped rather
 * than aborting the source — mirroring `rss-source`'s resilience.
 */
export async function fetchDevtoItems(
  config: DevtoConfig,
  fetchJson: JsonFetcher,
): Promise<RawItemPayload[]> {
  const body = await fetchJson(buildUrl(config));
  if (!Array.isArray(body)) {
    return [];
  }

  const items: RawItemPayload[] = [];
  for (const entry of body) {
    // Drop non-object entries (null, strings, …) instead of throwing on
    // property access — keeps one malformed entry from aborting the source.
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const candidate = {
      sourceType: "devto" as const,
      sourceUrl: typeof record.url === "string" ? record.url : "",
      title: typeof record.title === "string" ? record.title : "",
      summary:
        typeof record.description === "string" ? record.description : null,
      publishedAt: toIsoDate(record.published_at),
      tags: toTags(record.tag_list),
    };

    const result = createRawItemSchema.safeParse(candidate);
    if (result.success) {
      items.push(result.data);
    }
  }
  return items;
}

/** Wraps a dev.to query as an {@link ItemSource} for `runIngest`. */
export function devtoSource(
  config: DevtoConfig,
  fetchJson: JsonFetcher,
): ItemSource {
  const scope = config.tag ? `dev.to (${config.tag})` : "dev.to";
  return {
    label: scope,
    discover: () => fetchDevtoItems(config, fetchJson),
  };
}
