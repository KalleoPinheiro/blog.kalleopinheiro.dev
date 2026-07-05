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
  /**
   * Optional popularity window: `top=N` returns the most-reacted articles of
   * the past N days (dev.to's "top"), instead of the latest feed. This is how
   * we surface audience-validated content rather than every fresh post.
   */
  readonly top?: number;
  /**
   * Optional tag blocklist. Passed to dev.to as `tags_exclude` and also
   * re-checked client-side against each article's `tag_list` — used to drop
   * opinion/venting tags (watercooler, career, …).
   */
  readonly tagsExclude?: readonly string[];
  /** Optional engagement floor — drop articles below this many reactions. */
  readonly minReactions?: number;
  /**
   * Optional depth floor — drop articles below this reading time (minutes).
   * A decent proxy for technical depth: short posts skew toward hot takes.
   */
  readonly minReadingMinutes?: number;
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
  if (typeof config.top === "number" && config.top > 0) {
    params.set("top", String(config.top));
  }
  if (config.tagsExclude && config.tagsExclude.length > 0) {
    params.set("tags_exclude", config.tagsExclude.join(","));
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

/** Reads a numeric count field, treating anything non-finite as 0. */
function toCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** True when the article's tags intersect the configured blocklist. */
function hasExcludedTag(
  tags: readonly string[],
  exclude: readonly string[] | undefined,
): boolean {
  if (!exclude || exclude.length === 0) {
    return false;
  }
  const blocked = new Set(exclude.map((tag) => tag.toLowerCase()));
  return tags.some((tag) => blocked.has(tag.toLowerCase()));
}

/**
 * Applies the optional engagement floors (reactions + reading time). Each floor
 * is only enforced when configured `> 0`, mirroring `hn-source`'s `minPoints`.
 * Reactions read `positive_reactions_count`, falling back to
 * `public_reactions_count` when the former is absent.
 */
function passesEngagement(
  record: Record<string, unknown>,
  config: DevtoConfig,
): boolean {
  if (config.minReactions && config.minReactions > 0) {
    const reactions = toCount(
      record.positive_reactions_count ?? record.public_reactions_count,
    );
    if (reactions < config.minReactions) {
      return false;
    }
  }
  if (config.minReadingMinutes && config.minReadingMinutes > 0) {
    if (toCount(record.reading_time_minutes) < config.minReadingMinutes) {
      return false;
    }
  }
  return true;
}

/**
 * Fetches dev.to articles and maps them to {@link RawItemPayload}s (Phase D).
 * The network call is injected (`fetchJson`) so the mapping is unit-tested
 * without hitting the wire. A non-array response (e.g. an error object) yields
 * an empty list, and entries that fail the server schema — or the editorial
 * gates (blocklisted tags, engagement floors) — are dropped rather than
 * aborting the source, mirroring `rss-source`'s resilience.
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
    const tags = toTags(record.tag_list);
    // Editorial gates: skip blocklisted tags and anything below the engagement
    // floors before it can become a queued raw item.
    if (hasExcludedTag(tags, config.tagsExclude)) {
      continue;
    }
    if (!passesEngagement(record, config)) {
      continue;
    }
    const candidate = {
      sourceType: "devto" as const,
      sourceUrl: typeof record.url === "string" ? record.url : "",
      title: typeof record.title === "string" ? record.title : "",
      summary:
        typeof record.description === "string" ? record.description : null,
      publishedAt: toIsoDate(record.published_at),
      tags,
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
