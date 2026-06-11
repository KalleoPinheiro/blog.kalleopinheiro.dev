import type { RoutinesClient } from "./routines-client";
import {
  type FeedTextFetcher,
  fetchRssItems,
  type RssFeed,
} from "./rss-source";

/** Logger surface the routine needs; satisfied by `console`. */
export type RoutineLogger = Pick<Console, "log" | "warn" | "error">;

/** Injected collaborators for {@link runIngest}. */
export interface IngestDeps {
  readonly client: RoutinesClient;
  readonly feeds: readonly RssFeed[];
  readonly fetchText: FeedTextFetcher;
  readonly logger?: RoutineLogger;
}

/** Tally of one ingest run, returned for logging and exit-code decisions. */
export interface IngestSummary {
  readonly feeds: number;
  readonly discovered: number;
  readonly created: number;
  readonly deduplicated: number;
  readonly failed: number;
}

const noopLogger: RoutineLogger = {
  log: () => {},
  warn: () => {},
  error: () => {},
};

/**
 * Discovers items from every configured feed and submits each to the ingest
 * endpoint. Resilient by design (G4 discipline): a single feed fetch or a single
 * item submission that throws is logged and skipped, never aborting the run, so
 * one bad feed can't starve the others. Returns a {@link IngestSummary} tally.
 */
export async function runIngest(deps: IngestDeps): Promise<IngestSummary> {
  const logger = deps.logger ?? noopLogger;
  let discovered = 0;
  let created = 0;
  let deduplicated = 0;
  let failed = 0;

  for (const feed of deps.feeds) {
    let items: Awaited<ReturnType<typeof fetchRssItems>>;
    try {
      items = await fetchRssItems(feed, deps.fetchText);
    } catch (error) {
      failed += 1;
      logger.warn(`[ingest] feed failed: ${feed.url}`, error);
      continue;
    }

    discovered += items.length;
    for (const item of items) {
      try {
        const result = await deps.client.ingestRawItem(item);
        if (result.created) {
          created += 1;
        } else if (result.deduplicated) {
          deduplicated += 1;
        }
      } catch (error) {
        failed += 1;
        logger.error(`[ingest] item failed: ${item.sourceUrl}`, error);
      }
    }
  }

  return {
    feeds: deps.feeds.length,
    discovered,
    created,
    deduplicated,
    failed,
  };
}
