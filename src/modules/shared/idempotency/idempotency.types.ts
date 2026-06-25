/** The original response captured for a routine `POST`, replayed on retry. */
export interface StoredResponse {
  readonly status: number;
  readonly body: unknown;
}

/**
 * A row in the idempotency ledger (spec §5.2). A freshly **reserved** record has
 * no `response` yet (the handler is still in flight); once **finalized** the
 * `response` holds the original status + body to replay.
 */
export interface IdempotencyRecord {
  readonly key: string;
  readonly fingerprint: string;
  readonly response?: StoredResponse;
  /**
   * When the key was reserved. Stamped by the in-memory adapter's `reserve` so
   * its `prune` can expire stale entries (the Postgres adapter prunes on the
   * `created_at` column directly, so `toIdempotencyRecord` leaves this unset);
   * optional because the Postgres-mapped record does not carry it.
   */
  readonly createdAt?: Date;
}
