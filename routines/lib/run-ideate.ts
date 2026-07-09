import { z } from "zod";
import type { TokenBudget } from "./budget";
import { createBudgetStop } from "./budget-stop";
import { DEFAULT_CONCURRENCY, mapWithConcurrency } from "./concurrency";
import type { GenerateProposal } from "./ideate-prompt";
import type { RoutinesClient } from "./routines-client";
import type { RoutineLogger } from "./run-ingest";
import { selectTrending } from "./trends";

/** Default cap on how many queued items one ideate run consumes. */
export const DEFAULT_IDEATE_LIMIT = 10;

/** Default per-run token ceiling for an ideate run (Phase F guardrail). */
export const DEFAULT_IDEATE_TOKEN_BUDGET = 200_000;

/**
 * Default cap on proposals created per UTC day (spec 008 §2). Counted against
 * the persisted history, so manual re-runs (`workflow_dispatch`) never exceed
 * it the way a per-run limit alone would.
 */
export const DEFAULT_DAILY_PROPOSAL_CAP = 3;

/** Injected collaborators for {@link runIdeate}. */
export interface IdeateDeps {
  readonly client: Pick<
    RoutinesClient,
    "listRawItems" | "submitProposal" | "listProposals"
  >;
  readonly generate: GenerateProposal;
  /** Max queued items to process this run (defaults to {@link DEFAULT_IDEATE_LIMIT}). */
  readonly limit?: number;
  /**
   * Max proposals per UTC day (defaults to {@link DEFAULT_DAILY_PROPOSAL_CAP}).
   * `0` disables the cap, mirroring the token-budget convention.
   */
  readonly dailyCap?: number;
  /** Clock override for the daily-cap window (defaults to `Date.now`). */
  readonly now?: () => Date;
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
  /** Proposals created this run, for the daily Telegram digest (spec 008 §3). */
  readonly createdProposals: readonly CreatedProposal[];
}

/** A proposal created this run, paired with its source article (spec 008 §3). */
export interface CreatedProposal {
  readonly proposalId: string;
  readonly title: string;
  readonly sourceUrl: string;
}

/** Shape of the `data` envelope a `201` proposal submission returns. */
const createdProposalEnvelopeSchema = z.object({ id: z.string().min(1) });

/**
 * Extracts the created proposal's id from a `201` response envelope, or `null`
 * when the envelope is malformed — the digest then simply skips the entry
 * rather than failing the run.
 */
function extractProposalId(data: unknown): string | null {
  const parsed = createdProposalEnvelopeSchema.safeParse(data);
  return parsed.success ? parsed.data.id : null;
}

const noopLogger: RoutineLogger = {
  log: () => {},
  warn: () => {},
  error: () => {},
};

/** The UTC calendar day (`YYYY-MM-DD`) an ISO timestamp falls on. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * How many more proposals today's cap allows (spec 008 §2): the cap minus the
 * proposals whose `createdAt` falls on the current UTC day. Never negative.
 */
async function remainingDailyAllowance(
  client: Pick<RoutinesClient, "listProposals">,
  cap: number,
  now: () => Date,
): Promise<number> {
  const proposals = await client.listProposals();
  const today = utcDay(now());
  const createdToday = proposals.filter(
    (proposal) => utcDay(new Date(proposal.createdAt)) === today,
  ).length;
  return Math.max(0, cap - createdToday);
}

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
  const dailyCap = deps.dailyCap ?? DEFAULT_DAILY_PROPOSAL_CAP;
  const now = deps.now ?? (() => new Date());
  const concurrency = deps.concurrency ?? DEFAULT_CONCURRENCY;

  const queued = await deps.client.listRawItems("queued");

  // Spec 008 §2: the cap counts persisted proposals, so re-runs on the same
  // day only fill what is left of the daily allowance.
  let effectiveLimit = limit;
  if (dailyCap > 0) {
    const remaining = await remainingDailyAllowance(deps.client, dailyCap, now);
    effectiveLimit = Math.min(limit, remaining);
    if (effectiveLimit === 0) {
      logger.log(
        `[ideate] daily proposal cap (${dailyCap}) already reached; nothing to do`,
      );
      return {
        queued: queued.length,
        processed: 0,
        created: 0,
        conflicts: 0,
        failed: 0,
        inputTokens: 0,
        outputTokens: 0,
        budgetExhausted: false,
        createdProposals: [],
      };
    }
  }

  // Phase C: pick the strongest trends (recurring topics + recency), not the
  // first N by ingestion order.
  const batch = selectTrending(queued, effectiveLimit);

  let processed = 0;
  let created = 0;
  let conflicts = 0;
  let failed = 0;
  const createdProposals: CreatedProposal[] = [];

  const { shouldStop, wasExhausted } = createBudgetStop({
    budget: deps.budget,
    logger,
    label: "ideate",
    unit: "item(s)",
    getProcessed: () => processed,
  });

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
          const proposalId = extractProposalId(result.data);
          if (proposalId) {
            createdProposals.push({
              proposalId,
              title: draft.title,
              sourceUrl: item.sourceUrl,
            });
          }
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
    budgetExhausted: wasExhausted(),
    createdProposals,
  };
}
