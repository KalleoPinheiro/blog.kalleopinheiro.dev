/** The original response captured for a routine `POST`, replayed on retry. */
export interface StoredResponse {
  readonly status: number;
  readonly body: unknown;
}

/** A persisted idempotency ledger entry (spec §5.2): key + fingerprint + response. */
export interface IdempotencyRecord extends StoredResponse {
  readonly key: string;
  readonly fingerprint: string;
}
