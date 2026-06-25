import { and, eq, isNull, lt } from "drizzle-orm";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type IdempotencyKeyRow,
  idempotencyKeys,
} from "@/modules/shared/database/schema/idempotency-keys";
import type { IdempotencyRecord, StoredResponse } from "./idempotency.types";

/**
 * Persistence port for the idempotency ledger. The contract is built around an
 * **atomic reservation** so check-then-act races can't double-apply a side
 * effect: `reserve` claims the key for exactly one caller; `finalize` records
 * the response for a claimed key; `release` drops a still-pending claim so a
 * failed operation stays retryable.
 */
export interface IdempotencyStore {
  /**
   * Atomically claims `key`. Returns `undefined` when the caller won the claim
   * (the key was absent and is now reserved), or the existing record when the
   * key was already present — so only the first caller proceeds to run the
   * handler.
   */
  reserve(
    key: string,
    fingerprint: string,
  ): Promise<IdempotencyRecord | undefined>;
  /** Records the response for a previously reserved key. */
  finalize(key: string, response: StoredResponse): Promise<void>;
  /** Drops a still-pending (un-finalized) reservation so it can be retried. */
  release(key: string): Promise<void>;
  find(key: string): Promise<IdempotencyRecord | undefined>;
  /**
   * Deletes every key reserved before `olderThan`, bounding the ledger's growth
   * (scalability) and recovering keys left **pending** by a process that died
   * between `reserve` and `finalize`/`release` (resilience). Safe once the
   * retention window exceeds any cron re-delivery gap: a re-delivery after the
   * window re-executes, but the domain compare-and-set (spec §2.4) then rejects
   * the already-consumed parent with 409, so no duplicate is created.
   */
  prune(olderThan: Date): Promise<void>;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryIdempotencyStore implements IdempotencyStore {
  constructor(private readonly store: Map<string, IdempotencyRecord>) {}

  async reserve(
    key: string,
    fingerprint: string,
  ): Promise<IdempotencyRecord | undefined> {
    const existing = this.store.get(key);
    if (existing) {
      return existing;
    }
    // Stamp `createdAt` so `prune` can expire stale entries — keeping the
    // in-memory adapter a faithful mirror of the Postgres `created_at` column.
    this.store.set(key, { key, fingerprint, createdAt: new Date() });
    return undefined;
  }

  async finalize(key: string, response: StoredResponse): Promise<void> {
    const existing = this.store.get(key);
    if (existing) {
      this.store.set(key, { ...existing, response });
    }
  }

  async release(key: string): Promise<void> {
    if (!this.store.get(key)?.response) {
      this.store.delete(key);
    }
  }

  async find(key: string): Promise<IdempotencyRecord | undefined> {
    return this.store.get(key);
  }

  async prune(olderThan: Date): Promise<void> {
    for (const [key, record] of this.store) {
      if (record.createdAt && record.createdAt < olderThan) {
        this.store.delete(key);
      }
    }
  }
}

/** Maps a persisted row to the domain record (pending until finalized). */
export function toIdempotencyRecord(row: IdempotencyKeyRow): IdempotencyRecord {
  return {
    key: row.key,
    fingerprint: row.fingerprint,
    response:
      row.responseStatus === null
        ? undefined
        : { status: row.responseStatus, body: row.responseBody },
  };
}

/** Postgres adapter backed by Drizzle. */
export class PostgresIdempotencyStore implements IdempotencyStore {
  constructor(private readonly db: Database) {}

  async reserve(
    key: string,
    fingerprint: string,
  ): Promise<IdempotencyRecord | undefined> {
    // Atomic claim: INSERT ... ON CONFLICT DO NOTHING RETURNING. A returned row
    // means we won the claim; an empty result means the key already existed.
    const inserted = await this.db
      .insert(idempotencyKeys)
      .values({ key, fingerprint })
      .onConflictDoNothing()
      .returning();
    if (inserted[0]) {
      return undefined;
    }
    return this.find(key);
  }

  async finalize(key: string, response: StoredResponse): Promise<void> {
    await this.db
      .update(idempotencyKeys)
      .set({ responseStatus: response.status, responseBody: response.body })
      .where(eq(idempotencyKeys.key, key));
  }

  async release(key: string): Promise<void> {
    await this.db
      .delete(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.key, key),
          isNull(idempotencyKeys.responseStatus),
        ),
      );
  }

  async find(key: string): Promise<IdempotencyRecord | undefined> {
    const rows = await this.db
      .select()
      .from(idempotencyKeys)
      .where(eq(idempotencyKeys.key, key));
    return rows[0] ? toIdempotencyRecord(rows[0]) : undefined;
  }

  async prune(olderThan: Date): Promise<void> {
    // Prunes pending and finalized rows alike: a row older than the retention
    // window can no longer be a legitimate in-flight handler, so dropping it
    // both bounds growth and frees any claim a crashed process left pending.
    await this.db
      .delete(idempotencyKeys)
      .where(lt(idempotencyKeys.createdAt, olderThan));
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
