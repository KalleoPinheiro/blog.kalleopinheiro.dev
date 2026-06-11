import type { RssFeed } from "./rss-source";

/**
 * Parses the comma-separated `ROUTINE_RSS_FEEDS` env value into feed configs.
 * Blank entries are ignored and an unset/empty value yields no feeds (the
 * routine then logs "nothing configured" and exits cleanly).
 */
export function parseRssFeeds(raw: string | undefined): RssFeed[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((url) => url.trim())
    .filter((url) => url.length > 0)
    .map((url) => ({ url }));
}
