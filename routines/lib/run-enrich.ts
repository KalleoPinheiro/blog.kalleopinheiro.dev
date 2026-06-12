import { type GenerateDraft, toDraftPayload } from "./enrich-prompt";
import type { RoutinesClient } from "./routines-client";
import type { RoutineLogger } from "./run-ingest";

/** Default cap on how many approved proposals one enrich run consumes. */
export const DEFAULT_ENRICH_LIMIT = 5;

/** Injected collaborators for {@link runEnrich}. */
export interface EnrichDeps {
  readonly client: RoutinesClient;
  readonly generate: GenerateDraft;
  /** Max approved proposals to process this run (defaults to {@link DEFAULT_ENRICH_LIMIT}). */
  readonly limit?: number;
  readonly logger?: RoutineLogger;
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
 * Returns an {@link EnrichSummary}.
 */
export async function runEnrich(deps: EnrichDeps): Promise<EnrichSummary> {
  const logger = deps.logger ?? noopLogger;
  const limit = deps.limit ?? DEFAULT_ENRICH_LIMIT;

  const approved = await deps.client.listProposals("approved");
  const batch = approved.slice(0, limit);

  let created = 0;
  let conflicts = 0;
  let failed = 0;

  for (const proposal of batch) {
    try {
      const write = await deps.generate(proposal);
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
  }

  return {
    approved: approved.length,
    processed: batch.length,
    created,
    conflicts,
    failed,
  };
}
