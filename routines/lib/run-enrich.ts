import type { TokenBudget } from "./budget";
import { createBudgetStop } from "./budget-stop";
import { DEFAULT_CONCURRENCY, mapWithConcurrency } from "./concurrency";
import {
  type EnrichArticle,
  type EnrichInput,
  type GenerateDraft,
  toDraftPayload,
} from "./enrich-prompt";
import type { Proposal, RoutinesClient } from "./routines-client";
import type { RoutineLogger } from "./run-ingest";

/** Default cap on how many approved proposals one enrich run consumes. */
export const DEFAULT_ENRICH_LIMIT = 5;

/** Default per-run token ceiling for an enrich run (Phase F guardrail). */
export const DEFAULT_ENRICH_TOKEN_BUDGET = 200_000;

/**
 * Fetches + extracts a source article's text (spec 008 §5). Contract: never
 * throws — a failure yields `null` and the writer falls back to the proposal.
 */
export type FetchArticle = (url: string) => Promise<EnrichArticle | null>;

/** Injected collaborators for {@link runEnrich}. */
export interface EnrichDeps {
  readonly client: Pick<
    RoutinesClient,
    "listProposals" | "submitDraft" | "getRawItem"
  >;
  readonly generate: GenerateDraft;
  /**
   * Optional article fetcher (spec 008 §5). When absent, the writer always
   * works from the proposal alone (plus the source URL when resolvable).
   */
  readonly fetchArticle?: FetchArticle;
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
 * Assembles what the writer sees for one proposal (spec 008 §5): resolve the
 * source URL via the proposal's raw item, then fetch/extract the article text.
 * Every step is best-effort — a lookup or fetch failure only degrades the
 * input (nulls), never fails the item.
 */
async function buildEnrichInput(
  deps: Pick<EnrichDeps, "client" | "fetchArticle">,
  logger: RoutineLogger,
  proposal: Proposal,
): Promise<EnrichInput> {
  let sourceUrl: string | null = null;
  if (proposal.rawItemId) {
    try {
      const rawItem = await deps.client.getRawItem(proposal.rawItemId);
      sourceUrl = rawItem?.sourceUrl ?? null;
    } catch (error) {
      logger.warn(
        `[enrich] raw item lookup failed for proposal ${proposal.id}; writing from the proposal alone`,
        error,
      );
    }
  }
  const article =
    sourceUrl && deps.fetchArticle ? await deps.fetchArticle(sourceUrl) : null;
  return { proposal, sourceUrl, article };
}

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

  const { shouldStop, wasExhausted } = createBudgetStop({
    budget: deps.budget,
    logger,
    label: "enrich",
    unit: "proposal(s)",
    getProcessed: () => processed,
  });

  await mapWithConcurrency(
    batch,
    concurrency,
    async (proposal) => {
      processed += 1;
      try {
        const input = await buildEnrichInput(deps, logger, proposal);
        const { value: write, usage } = await deps.generate(input);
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
    budgetExhausted: wasExhausted(),
  };
}
