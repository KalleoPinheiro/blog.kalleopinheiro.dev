import type { TokenBudget } from "./budget";
import { DEFAULT_CONCURRENCY, mapWithConcurrency } from "./concurrency";
import { type GenerateDraft, toDraftPayload } from "./enrich-prompt";
import type { RoutinesClient } from "./routines-client";
import type { RoutineLogger } from "./run-ingest";

/** Default cap on how many approved proposals one enrich run consumes. */
export const DEFAULT_ENRICH_LIMIT = 5;

/** Default per-run token ceiling for an enrich run (Phase F guardrail). */
export const DEFAULT_ENRICH_TOKEN_BUDGET = 200_000;

/** Injected collaborators for {@link runEnrich}. */
export interface EnrichDeps {
  readonly client: Pick<RoutinesClient, "listProposals" | "submitDraft">;
  readonly generate: GenerateDraft;
  /** Max approved proposals to process this run (defaults to {@link DEFAULT_ENRICH_LIMIT}). */
  readonly limit?: number;
  /** Optional per-run token budget; the run stops once it is exhausted. */
  readonly budget?: TokenBudget;
  readonly logger?: RoutineLogger;
  /** Max concurrent model calls (defaults to {@link DEFAULT_CONCURRENCY}). */
  readonly concurrency?: number;
}

/** Tally of one enrich run, returned for logging and exit-code decisions. */
export interface EnrichSummary {
  /** Approved proposals discovered (before the limit is applied). */
  readonly approved: number;
  /** Proposals actually attempted this run. */
  readonly processed: number;
  /** Drafts created (`201`). */
  readonly created: number;
  /** Proposals skipped because they were no longer approved (`409`). */
  readonly conflicts: number;
  /** Proposals that errored during writing or submission. */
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
 * Reads the approved proposals, asks the model to write a full draft per
 * proposal, and submits each to the drafts endpoint (spec §5, Phase 5 —
 * Enrich-and-Write). Resilient by design: a write or submission that throws is
 * logged and skipped, and a `409` (parent no longer approved, G2) is counted as
 * a conflict rather than a failure, so one bad proposal never aborts the batch.
 * A per-run token `budget` (Phase F) stops the loop early once exhausted,
 * capping cost. Returns an {@link EnrichSummary}.
 */
export async function runEnrich(deps: EnrichDeps): Promise<EnrichSummary> {
  const logger = deps.logger ?? noopLogger;
  const limit = deps.limit ?? DEFAULT_ENRICH_LIMIT;
  const concurrency = deps.concurrency ?? DEFAULT_CONCURRENCY;

  const approved = await deps.client.listProposals("approved");
  const batch = approved.slice(0, limit);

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
        `[enrich] token budget exhausted after ${processed} proposal(s); stopping`,
      );
    }
    return true;
  }

  await mapWithConcurrency(
    batch,
    concurrency,
    async (proposal) => {
      processed += 1;
      try {
        const { value: write, usage } = await deps.generate(proposal);
        deps.budget?.add(usage);
        const result = await deps.client.submitDraft(
          toDraftPayload(proposal, write),
        );
        if (result.created) {
          created += 1;
        } else if (result.conflict) {
          conflicts += 1;
        }
      } catch (error) {
        failed += 1;
        logger.error(`[enrich] proposal failed: ${proposal.id}`, error);
      }
    },
    shouldStop,
  );

  const usage = deps.budget?.usage() ?? { inputTokens: 0, outputTokens: 0 };
  return {
    approved: approved.length,
    processed,
    created,
    conflicts,
    failed,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    budgetExhausted,
  };
}
