import { eq } from "drizzle-orm";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type IdempotencyKeyRow,
  idempotencyKeys,
} from "@/modules/shared/database/schema/idempotency-keys";
import type { IdempotencyRecord } from "./idempotency.types";

/**
 * Persistence port for the idempotency ledger. `save` is insert-once: a record
 * already present for the key is left untouched (the first response wins), so a
 * racing duplicate never overwrites the original outcome.
 */
export interface IdempotencyStore {
  find(key: string): Promise<IdempotencyRecord | undefined>;
  save(record: IdempotencyRecord): Promise<void>;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  constructor(private readonly store: Map<string, IdempotencyRecord>) {}

  async find(key: string): Promise<IdempotencyRecord | undefined> {
    return this.store.get(key);
  }

  async save(record: IdempotencyRecord): Promise<void> {
    // Insert-once, mirroring the Postgres ON CONFLICT DO NOTHING.
    if (!this.store.has(record.key)) {
      this.store.set(record.key, record);
    }
  }
}

/** Maps a persisted row to the domain record. */
export function toIdempotencyRecord(row: IdempotencyKeyRow): IdempotencyRecord {
  return {
    key: row.key,
    fingerprint: row.fingerprint,
    status: row.responseStatus,
    body: row.responseBody,
  };
}

/** Postgres adapter backed by Drizzle. */
export class PostgresIdempotencyStore implements IdempotencyStore {
  constructor(private readonly db: Database) {}

  async find(key: string): Promise<IdempotencyRecord | undefined> {
    const rows = await this.db
      .select()
      .from(idempotencyKeys)
      .where(eq(idempotencyKeys.key, key));
    return rows[0] ? toIdempotencyRecord(rows[0]) : undefined;
  }

  async save(record: IdempotencyRecord): Promise<void> {
    await this.db
      .insert(idempotencyKeys)
      .values({
        key: record.key,
        fingerprint: record.fingerprint,
        responseStatus: record.status,
        responseBody: record.body,
      })
      .onConflictDoNothing();
  }
}

/**
 * Returns the idempotency store for the active persistence mode (no silent
 * fallback): Postgres when configured, in-memory only in explicit test mode.
 */
export function getIdempotencyStore(): IdempotencyStore {
  if (resolveDbMode() === "postgres") {
    return new PostgresIdempotencyStore(getDb());
  }
  return new InMemoryIdempotencyStore(getDatabase().idempotencyKeys);
}
