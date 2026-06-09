import {
  getIdempotencyStore,
  type IdempotencyStore,
} from "./idempotency.store";
import type { StoredResponse } from "./idempotency.types";

/**
 * Result of running an operation through the idempotency ledger:
 * - `executed` — first time this key was seen; the handler ran and its response
 *   was stored;
 * - `replayed` — same key + same fingerprint; the stored response is returned
 *   and the handler did **not** run (no side effect re-applied);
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
  | { readonly kind: "conflict" };

/**
 * Runs `handler` under the request-idempotency contract (spec §5.2, G4).
 *
 * The handler runs **at most once** per key: on the first call its response is
 * persisted and returned (`executed`); subsequent calls with the same key replay
 * that response without re-running the handler (`replayed`) or, when the
 * fingerprint differs, short-circuit to `conflict`. A throwing handler stores
 * nothing, so genuinely failed operations remain retryable.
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
  const existing = await store.find(key);
  if (existing) {
    if (existing.fingerprint !== fingerprint) {
      return { kind: "conflict" };
    }
    return { kind: "replayed", status: existing.status, body: existing.body };
  }

  const response = await handler();
  await store.save({ key, fingerprint, ...response });
  return { kind: "executed", status: response.status, body: response.body };
}
