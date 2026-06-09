import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Request-idempotency ledger (spec §5.2, G4) — infrastructure, **not** a domain
 * entity. Keyed by the client-supplied `Idempotency-Key` (a UUID per logical
 * routine `POST`). A row is written in two phases: first **reserved** atomically
 * (key + fingerprint, response columns NULL) so only one caller runs the side
 * effect, then **finalized** with the original response (status + body). A
 * re-delivery carrying the same key replays the finalized response; a same-key/
 * different-fingerprint call is rejected (409) by the caller.
 */
export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  responseStatus: integer("response_status"),
  responseBody: jsonb("response_body"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type IdempotencyKeyRow = typeof idempotencyKeys.$inferSelect;
export type IdempotencyKeyInsert = typeof idempotencyKeys.$inferInsert;
