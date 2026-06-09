import {
  getIdempotencyStore,
  type IdempotencyStore,
} from "./idempotency.store";
import type { StoredResponse } from "./idempotency.types";

/**
 * Result of running an operation through the idempotency ledger:
 * - `executed` — first time this key was seen; the handler ran and its response
 *   was stored;
 * - `replayed` — same key + same fingerprint, already finalized; the stored
 *   response is returned and the handler did **not** run (no side effect);
 * - `in_progress` — same key + same fingerprint, but the first call is still
 *   running (response not yet stored); the caller retries later;
 * - `conflict` — same key but a different fingerprint (the key was reused for a
 *   different request); the caller maps this to 409 and applies no side effect.
 */
export type IdempotencyOutcome =
  | {
      readonly kind: "executed";
      readonly status: number;
      readonly body: unknown;
    }
  | {
      readonly kind: "replayed";
      readonly status: number;
      readonly body: unknown;
    }
  | { readonly kind: "in_progress" }
  | { readonly kind: "conflict" };

/**
 * Runs `handler` under the request-idempotency contract (spec §5.2, G4).
 *
 * The race-safe flow is two-phase: `reserve` atomically claims the key, so only
 * the winning caller runs the handler **at most once**; losers replay the
 * finalized response, see `in_progress` while it is still running, or get a
 * `conflict` on a fingerprint mismatch. A throwing handler `release`s the claim
 * so the operation stays retryable, then re-throws.
 *
 * The store is injected (default: the active adapter) to keep the unit testable
 * without a real database.
 */
export async function withIdempotency(
  key: string,
  fingerprint: string,
  handler: () => Promise<StoredResponse>,
  store: IdempotencyStore = getIdempotencyStore(),
): Promise<IdempotencyOutcome> {
  const existing = await store.reserve(key, fingerprint);
  if (existing) {
    if (existing.fingerprint !== fingerprint) {
      return { kind: "conflict" };
    }
    if (!existing.response) {
      return { kind: "in_progress" };
    }
    return {
      kind: "replayed",
      status: existing.response.status,
      body: existing.response.body,
    };
  }

  try {
    const response = await handler();
    await store.finalize(key, response);
    return { kind: "executed", status: response.status, body: response.body };
  } catch (error) {
    await store.release(key);
    throw error;
  }
}
