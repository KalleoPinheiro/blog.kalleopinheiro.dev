import { DEFAULT_CONCURRENCY, mapWithConcurrency } from "./concurrency";
import type { RoutinesClient } from "./routines-client";
import type { ItemSource } from "./source";

/** Logger surface the routine needs; satisfied by `console`. */
export type RoutineLogger = Pick<Console, "log" | "warn" | "error">;

/** Injected collaborators for {@link runIngest}. */
export interface IngestDeps {
  readonly client: Pick<RoutinesClient, "ingestRawItem">;
  /** Discovery sources (RSS feeds, dev.to, …) — see {@link ItemSource}. */
  readonly sources: readonly ItemSource[];
  readonly logger?: RoutineLogger;
  /** Max concurrent `ingestRawItem` calls per source (defaults to {@link DEFAULT_CONCURRENCY}). */
  readonly concurrency?: number;
}

/** Tally of one ingest run, returned for logging and exit-code decisions. */
export interface IngestSummary {
  readonly sources: number;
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
 * Discovers items from every configured source and submits each to the ingest
 * endpoint (Phase D — multi-source). Resilient by design (G4 discipline): a
 * single source's discover or a single item submission that throws is logged
 * and skipped, never aborting the run, so one bad source can't starve the
 * others. Returns a {@link IngestSummary} tally.
 */
export async function runIngest(deps: IngestDeps): Promise<IngestSummary> {
  const logger = deps.logger ?? noopLogger;
  const concurrency = deps.concurrency ?? DEFAULT_CONCURRENCY;
  let discovered = 0;
  let created = 0;
  let deduplicated = 0;
  let failed = 0;

  for (const source of deps.sources) {
    let items: Awaited<ReturnType<ItemSource["discover"]>>;
    try {
      items = await source.discover();
    } catch (error) {
      failed += 1;
      logger.warn(`[ingest] source failed: ${source.label}`, error);
      continue;
    }

    discovered += items.length;
    await mapWithConcurrency(items, concurrency, async (item) => {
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
    });
  }

  return {
    sources: deps.sources.length,
    discovered,
    created,
    deduplicated,
    failed,
  };
}
