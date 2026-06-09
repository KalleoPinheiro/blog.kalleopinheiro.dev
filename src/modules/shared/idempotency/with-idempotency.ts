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

/** Bounded-retry policy for persisting the response after the handler runs. */
export interface FinalizeRetryOptions {
  /** Total finalize attempts before surfacing the error (default 3). */
  readonly attempts?: number;
  /** Base backoff in ms; doubles each attempt (default 50). */
  readonly backoffMs?: number;
  /** Delay function, injected so tests run without real timers. */
  readonly sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_FINALIZE_ATTEMPTS = 3;
const DEFAULT_FINALIZE_BACKOFF_MS = 50;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Persists the response, retrying with exponential backoff. The claim is **not**
 * released on failure: the side effect is already committed, so dropping the
 * claim would force a duplicate re-run. After exhausting attempts the last error
 * is surfaced and the key stays reserved (the operation is not re-executed).
 */
async function finalizeWithRetry(
  store: IdempotencyStore,
  key: string,
  response: StoredResponse,
  retry: FinalizeRetryOptions,
): Promise<void> {
  const attempts = retry.attempts ?? DEFAULT_FINALIZE_ATTEMPTS;
  const backoffMs = retry.backoffMs ?? DEFAULT_FINALIZE_BACKOFF_MS;
  const sleep = retry.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await store.finalize(key, response);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await sleep(backoffMs * 2 ** (attempt - 1));
      }
    }
  }
  throw lastError;
}

/**
 * Runs `handler` under the request-idempotency contract (spec §5.2, G4).
 *
 * The race-safe flow is two-phase: `reserve` atomically claims the key, so only
 * the winning caller runs the handler **at most once**; losers replay the
 * finalized response, see `in_progress` while it is still running, or get a
 * `conflict` on a fingerprint mismatch.
 *
 * Failures are handled asymmetrically: a throwing **handler** runs before any
 * side effect is persisted, so the claim is `release`d and the error re-thrown
 * (the operation stays retryable). A **finalize** failure happens *after* the
 * side effect committed, so the claim is kept and the write is retried with
 * backoff — never released, to avoid a duplicate re-run.
 *
 * The store is injected (default: the active adapter) to keep the unit testable
 * without a real database; `retry` tunes the finalize backoff.
 */
export async function withIdempotency(
  key: string,
  fingerprint: string,
  handler: () => Promise<StoredResponse>,
  store: IdempotencyStore = getIdempotencyStore(),
  retry: FinalizeRetryOptions = {},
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

  let response: StoredResponse;
  try {
    response = await handler();
  } catch (error) {
    // Handler failed before persisting any response → drop the claim so the
    // operation can be retried cleanly.
    await store.release(key);
    throw error;
  }

  // Side effect committed: persist the response (retrying), never releasing.
  await finalizeWithRetry(store, key, response, retry);
  return { kind: "executed", status: response.status, body: response.body };
}
