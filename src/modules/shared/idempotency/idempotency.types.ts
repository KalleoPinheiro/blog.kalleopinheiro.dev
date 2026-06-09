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
}
