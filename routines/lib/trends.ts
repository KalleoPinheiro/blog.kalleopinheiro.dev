import type { RawItem } from "./routines-client";

/** Weight applied to a topic's cross-item frequency (the "trend" signal). */
const TREND_WEIGHT = 1;
/** Weight applied to recency (newer items rank higher). */
const RECENCY_WEIGHT = 0.5;
/** Recency horizon: an item older than this contributes ~no recency score. */
const RECENCY_HORIZON_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** A raw item paired with its computed trend score (higher = more trending). */
export interface ScoredRawItem {
  readonly item: RawItem;
  readonly score: number;
}

/**
 * Recency in `[0, 1]`: 1 for "now", decaying linearly to 0 at the horizon. A
 * missing/unparseable `publishedAt` yields 0 (we can't claim it's fresh).
 */
function recencyScore(publishedAt: string | null, now: number): number {
  if (!publishedAt) {
    return 0;
  }
  const ts = Date.parse(publishedAt);
  if (Number.isNaN(ts)) {
    return 0;
  }
  const ageDays = (now - ts) / MS_PER_DAY;
  if (ageDays <= 0) {
    return 1;
  }
  return Math.max(0, 1 - ageDays / RECENCY_HORIZON_DAYS);
}

/**
 * Scores one item: a **trend** signal (how strongly its topics recur across the
 * batch — the most-shared tag's frequency) plus a **recency** signal. `tagFreq`
 * counts tag occurrences across all candidate items, so a topic many items
 * cover scores higher — the "biggest trends" rather than arrival order.
 */
function scoreItem(
  item: RawItem,
  tagFreq: Map<string, number>,
  now: number,
): number {
  const peakTagFreq = item.tags.reduce(
    (max, tag) => Math.max(max, tagFreq.get(tag) ?? 0),
    0,
  );
  return (
    TREND_WEIGHT * peakTagFreq +
    RECENCY_WEIGHT * recencyScore(item.publishedAt, now)
  );
}

/**
 * Ranks the candidate items by trend score and returns the top `limit`
 * (gaps-and-roadmap Phase C). Selection is by *trend strength* (recurring topics
 * across sources) and recency — not the order items happened to be ingested.
 * Ties break by most-recent `createdAt` then `id`, so the result is stable.
 */
export function selectTrending(
  items: readonly RawItem[],
  limit: number,
  now: number = Date.now(),
): RawItem[] {
  const tagFreq = new Map<string, number>();
  for (const item of items) {
    for (const tag of item.tags) {
      tagFreq.set(tag, (tagFreq.get(tag) ?? 0) + 1);
    }
  }

  return items
    .map((item) => ({ item, score: scoreItem(item, tagFreq, now) }))
    .sort(compareScored)
    .slice(0, limit)
    .map((scored) => scored.item);
}

/** Descending by score, then newest `createdAt`, then `id` for a stable order. */
function compareScored(a: ScoredRawItem, b: ScoredRawItem): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  if (a.item.createdAt !== b.item.createdAt) {
    return b.item.createdAt.localeCompare(a.item.createdAt);
  }
  return a.item.id.localeCompare(b.item.id);
}
