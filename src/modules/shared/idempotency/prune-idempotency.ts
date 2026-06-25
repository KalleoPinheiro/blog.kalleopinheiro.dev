import { logger } from "@/modules/shared/logging/logger";
import {
  getIdempotencyStore,
  type IdempotencyStore,
} from "./idempotency.store";

/**
 * Retention window for the request-idempotency ledger (spec §5.2). A key only
 * needs to outlive any cron re-delivery gap; seven days is far beyond that, so a
 * legitimate retry still replays while the table stays bounded. A re-delivery
 * after the window re-executes, but the domain compare-and-set (spec §2.4) then
 * rejects the already-consumed parent with 409 — no duplicate is created.
 */
export const IDEMPOTENCY_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Best-effort housekeeping: prunes idempotency keys older than the retention
 * window (spec §5.2 "retention window"). Bounds the ledger's growth and recovers
 * any claim a crashed process left pending. Never throws — it runs as a side
 * effect of an unrelated operation, so a maintenance failure must not fail it.
 * Returns whether the prune completed without error. The store and clock are
 * injectable for tests.
 */
export async function pruneExpiredIdempotencyKeys(
  store: IdempotencyStore = getIdempotencyStore(),
  now: Date = new Date(),
): Promise<boolean> {
  try {
    await store.prune(new Date(now.getTime() - IDEMPOTENCY_RETENTION_MS));
    return true;
  } catch (error) {
    // Best-effort, but a chronic failure would let the ledger grow unbounded
    // with no signal — surface it at warn so it is observable (Phase F).
    logger.warn(
      { scope: "idempotency-prune", err: error },
      "idempotency ledger prune failed",
    );
    return false;
  }
}
