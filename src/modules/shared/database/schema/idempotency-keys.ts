import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Request-idempotency ledger (spec §5.2, G4) — infrastructure, **not** a domain
 * entity. Keyed by the client-supplied `Idempotency-Key` (a UUID per logical
 * routine `POST`). Stores the request `fingerprint` (SHA-256 of method + route +
 * canonical payload + auth scope) plus the original response (status + body), so
 * a re-delivery carrying the same key replays the first result without
 * re-applying side effects; a same-key/different-fingerprint call is rejected
 * (409) by the caller.
 */
export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  responseStatus: integer("response_status").notNull(),
  responseBody: jsonb("response_body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type IdempotencyKeyRow = typeof idempotencyKeys.$inferSelect;
export type IdempotencyKeyInsert = typeof idempotencyKeys.$inferInsert;
