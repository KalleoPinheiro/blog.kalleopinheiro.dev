import type { RssFeed } from "./rss-source";

/**
 * Feeds the ingest scans when `ROUTINE_RSS_FEEDS` is not set (spec 008 §1):
 * Medium tag feeds for the blog's core themes plus Olhar Digital, a pt-BR
 * tech-news source aligned with the blog's language.
 */
export const DEFAULT_RSS_FEEDS: readonly RssFeed[] = [
  { url: "https://medium.com/feed/tag/software-engineering" },
  { url: "https://medium.com/feed/tag/artificial-intelligence" },
  { url: "https://olhardigital.com.br/feed/" },
];

/** Sentinel value that disables RSS ingestion explicitly (spec 008 §1). */
const DISABLE_SENTINEL = "none";

/**
 * Parses the comma-separated `ROUTINE_RSS_FEEDS` env value into feed configs.
 * Unset or blank yields {@link DEFAULT_RSS_FEEDS}; the sentinel `none`
 * (case-insensitive) disables RSS entirely; any other value overrides the
 * defaults. Blank entries in the list are ignored.
 */
export function parseRssFeeds(raw: string | undefined): RssFeed[] {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return [...DEFAULT_RSS_FEEDS];
  }
  if (trimmed.toLowerCase() === DISABLE_SENTINEL) {
    return [];
  }
  return trimmed
    .split(",")
    .map((url) => url.trim())
    .filter((url) => url.length > 0)
    .map((url) => ({ url }));
}
