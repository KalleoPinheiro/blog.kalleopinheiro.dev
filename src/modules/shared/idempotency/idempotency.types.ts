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
   * When the key was reserved. Used only by the in-memory adapter's `prune`
   * (the Postgres adapter prunes on the `created_at` column directly); optional
   * so normal reserve/finalize paths and their assertions are unaffected.
   */
  readonly createdAt?: Date;
}
