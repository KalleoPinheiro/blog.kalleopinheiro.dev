import Parser from "rss-parser";
import { createRawItemSchema } from "@/modules/curation/domain/raw-item.schema";
import type { RawItemPayload } from "./routines-client";
import type { ItemSource } from "./source";

/** Fetches the raw feed document (XML) for a URL; injectable for tests. */
export type FeedTextFetcher = (url: string) => Promise<string>;

/** A configured RSS source to discover from. */
export interface RssFeed {
  readonly url: string;
  /** Static tags applied to every item from this feed (e.g. topic labels). */
  readonly tags?: readonly string[];
}

/** Normalises an entry's publish date to an ISO-8601 string, or `null`. */
function toIsoDate(item: Parser.Item): string | null {
  if (item.isoDate) {
    return item.isoDate;
  }
  if (item.pubDate) {
    const parsed = new Date(item.pubDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return null;
}

/** Dedupes and trims the feed-level and entry-level tags into one list. */
function mergeTags(feed: RssFeed, item: Parser.Item): string[] {
  const fromItem = item.categories ?? [];
  const merged = [...(feed.tags ?? []), ...fromItem]
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
  return [...new Set(merged)];
}

/**
 * Fetches a feed and maps its entries to {@link RawItemPayload}s the Ingest
 * routine can POST. The network call is injected (`fetchText`) so the mapping is
 * unit-tested against real XML without hitting the wire. Entries that fail the
 * server schema (missing link/title) are dropped rather than aborting the feed.
 */
export async function fetchRssItems(
  feed: RssFeed,
  fetchText: FeedTextFetcher,
  parser: Parser = new Parser(),
): Promise<RawItemPayload[]> {
  const xml = await fetchText(feed.url);
  const parsed = await parser.parseString(xml);

  const items: RawItemPayload[] = [];
  for (const item of parsed.items) {
    const candidate = {
      sourceType: "rss" as const,
      sourceUrl: item.link ?? "",
      title: item.title ?? "",
      summary: item.contentSnippet ?? item.content ?? null,
      publishedAt: toIsoDate(item),
      tags: mergeTags(feed, item),
    };

    const result = createRawItemSchema.safeParse(candidate);
    if (result.success) {
      items.push(result.data);
    }
  }
  return items;
}

/** Wraps each configured feed as an {@link ItemSource} for `runIngest`. */
export function rssSources(
  feeds: readonly RssFeed[],
  fetchText: FeedTextFetcher,
  parser: Parser = new Parser(),
): ItemSource[] {
  return feeds.map((feed) => ({
    label: feed.url,
    discover: () => fetchRssItems(feed, fetchText, parser),
  }));
}
