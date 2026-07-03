import type { TokenBudget } from "./budget";
import { DEFAULT_CONCURRENCY, mapWithConcurrency } from "./concurrency";
import type { GenerateProposal } from "./ideate-prompt";
import type { RoutinesClient } from "./routines-client";
import type { RoutineLogger } from "./run-ingest";
import { selectTrending } from "./trends";

/** Default cap on how many queued items one ideate run consumes. */
export const DEFAULT_IDEATE_LIMIT = 10;

/** Default per-run token ceiling for an ideate run (Phase F guardrail). */
export const DEFAULT_IDEATE_TOKEN_BUDGET = 200_000;

/** Injected collaborators for {@link runIdeate}. */
export interface IdeateDeps {
  readonly client: Pick<RoutinesClient, "listRawItems" | "submitProposal">;
  readonly generate: GenerateProposal;
  /** Max queued items to process this run (defaults to {@link DEFAULT_IDEATE_LIMIT}). */
  readonly limit?: number;
  /** Optional per-run token budget; the run stops once it is exhausted. */
  readonly budget?: TokenBudget;
  readonly logger?: RoutineLogger;
  /** Max concurrent model calls (defaults to {@link DEFAULT_CONCURRENCY}). */
  readonly concurrency?: number;
}

/** Tally of one ideate run, returned for logging and exit-code decisions. */
export interface IdeateSummary {
  /** Queued items discovered (before the limit is applied). */
  readonly queued: number;
  /** Items actually attempted this run. */
  readonly processed: number;
  /** Proposals created (`201`). */
  readonly created: number;
  /** Items skipped because they were no longer queued (`409`). */
  readonly conflicts: number;
  /** Items that errored during generation or submission. */
  readonly failed: number;
  /** Input tokens consumed by the model this run. */
  readonly inputTokens: number;
  /** Output tokens consumed by the model this run. */
  readonly outputTokens: number;
  /** True when the run stopped early because the token budget was exhausted. */
  readonly budgetExhausted: boolean;
}

const noopLogger: RoutineLogger = {
  log: () => {},
  warn: () => {},
  error: () => {},
};

/**
 * Reads the queued raw items, asks the model for a proposal per item, and
 * submits each to the proposals endpoint (spec §5, Phase 5 — Ideate). Resilient
 * by design: a generation or submission that throws is logged and skipped, and
 * a `409` (item already consumed, G2) is counted as a conflict rather than a
 * failure, so one bad item never aborts the batch. A per-run token `budget`
 * (Phase F) stops the loop early once exhausted, capping cost. Returns an
 * {@link IdeateSummary}.
 */
export async function runIdeate(deps: IdeateDeps): Promise<IdeateSummary> {
  const logger = deps.logger ?? noopLogger;
  const limit = deps.limit ?? DEFAULT_IDEATE_LIMIT;
  const concurrency = deps.concurrency ?? DEFAULT_CONCURRENCY;

  const queued = await deps.client.listRawItems("queued");
  // Phase C: pick the strongest trends (recurring topics + recency), not the
  // first N by ingestion order.
  const batch = selectTrending(queued, limit);

  let processed = 0;
  let created = 0;
  let conflicts = 0;
  let failed = 0;
  let budgetExhausted = false;
  let loggedExhausted = false;

  /** Checked by every worker before it pulls the next item (not per-batch). */
  function shouldStop(): boolean {
    if (!deps.budget?.isExhausted()) {
      return false;
    }
    budgetExhausted = true;
    if (!loggedExhausted) {
      loggedExhausted = true;
      logger.warn(
        `[ideate] token budget exhausted after ${processed} item(s); stopping`,
      );
    }
    return true;
  }

  await mapWithConcurrency(
    batch,
    concurrency,
    async (item) => {
      processed += 1;
      try {
        const { value: draft, usage } = await deps.generate(item);
        deps.budget?.add(usage);
        const result = await deps.client.submitProposal({
          rawItemId: item.id,
          ...draft,
        });
        if (result.created) {
          created += 1;
        } else if (result.conflict) {
          conflicts += 1;
        }
      } catch (error) {
        failed += 1;
        logger.error(`[ideate] item failed: ${item.id}`, error);
      }
    },
    shouldStop,
  );

  const usage = deps.budget?.usage() ?? { inputTokens: 0, outputTokens: 0 };
  return {
    queued: queued.length,
    processed,
    created,
    conflicts,
    failed,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    budgetExhausted,
  };
}
