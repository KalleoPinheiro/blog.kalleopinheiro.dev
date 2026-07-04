import { and, eq, inArray } from "drizzle-orm";
import type {
  CreateRawItemInput,
  RawItem,
  RawItemStatus,
} from "@/modules/curation/domain/curation.types";
import { nextState } from "@/modules/curation/domain/transitions";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { logMissingTimestamp } from "@/modules/shared/database/timestamp-fallback";
import {
  type RawItemRow,
  rawItems,
} from "@/modules/shared/database/schema/raw-items";

/**
 * Resolves the discard target (spec §2.1: `new|queued → discarded`) from the
 * row's ACTUAL current status — never
 * assumed. Each origin is looked up through {@link nextState} individually
 * (not a single hardcoded `from`), so a future TRANSITIONS change that makes
 * `new` and `queued` diverge is still handled correctly. Returns `undefined`
 * when `from` is not a legal discard origin (CAS miss).
 */
function resolveDiscardTarget(from: RawItemStatus): RawItemStatus | undefined {
  switch (from) {
    case "new":
      return nextState("rawItem", "new", "discard");
    case "queued":
      return nextState("rawItem", "queued", "discard");
    default:
      return undefined;
  }
}

/**
 * Persistence contract for RawItems. Status changes are exposed as intent-named
 * transition methods (never a generic status setter): each performs a
 * compare-and-set on the current state (spec §2.4) and resolves to the updated
 * entity, or `undefined` when the item is not in the expected state (already
 * moved / not found) — which the caller surfaces as HTTP 409.
 */
export interface RawItemRepository {
  create(input: CreateRawItemInput): Promise<RawItem>;
  /**
   * Ingest dedup (spec §1.1, G4): UPSERT on the unique (canonical) `sourceUrl`
   * with `ON CONFLICT DO NOTHING`. Resolves to the created item, or `undefined`
   * when the URL was already ingested — a no-op that never resurrects
   * `discarded`/`ideated` items.
   */
  ingest(input: CreateRawItemInput): Promise<RawItem | undefined>;
  findById(id: string): Promise<RawItem | undefined>;
  findAll(): Promise<RawItem[]>;
  findByStatus(status: RawItemStatus): Promise<RawItem[]>;
  queue(id: string): Promise<RawItem | undefined>;
  ideate(id: string): Promise<RawItem | undefined>;
  discard(id: string): Promise<RawItem | undefined>;
}

/** In-memory adapter (explicit test mode only). */
export class InMemoryRawItemRepository implements RawItemRepository {
  constructor(private readonly store: Map<string, RawItem>) {}

  async create(input: CreateRawItemInput): Promise<RawItem> {
    // Mirror the schema's unique(source_url): the Postgres adapter would reject
    // a duplicate on insert, so the in-memory adapter must behave the same.
    for (const existing of this.store.values()) {
      if (existing.sourceUrl === input.sourceUrl) {
        throw new Error(`Duplicate sourceUrl: ${input.sourceUrl}`);
      }
    }
    const now = new Date().toISOString();
    const item: RawItem = {
      ...input,
      id: crypto.randomUUID(),
      status: "new",
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(item.id, item);
    return item;
  }

  async ingest(input: CreateRawItemInput): Promise<RawItem | undefined> {
    // ON CONFLICT DO NOTHING: a known sourceUrl re-ingest is a no-op.
    for (const existing of this.store.values()) {
      if (existing.sourceUrl === input.sourceUrl) {
        return undefined;
      }
    }
    return this.create(input);
  }

  async findById(id: string): Promise<RawItem | undefined> {
    return this.store.get(id);
  }

  async findAll(): Promise<RawItem[]> {
    return Array.from(this.store.values());
  }

  async findByStatus(status: RawItemStatus): Promise<RawItem[]> {
    return Array.from(this.store.values()).filter(
      (item) => item.status === status,
    );
  }

  async queue(id: string): Promise<RawItem | undefined> {
    return this.casFrom(id, ["new"], nextState("rawItem", "new", "queue"));
  }

  async ideate(id: string): Promise<RawItem | undefined> {
    return this.casFrom(
      id,
      ["queued"],
      nextState("rawItem", "queued", "ideate"),
    );
  }

  async discard(id: string): Promise<RawItem | undefined> {
    const item = this.store.get(id);
    if (!item) {
      return undefined;
    }
    const to = resolveDiscardTarget(item.status);
    if (to === undefined) {
      return undefined;
    }
    return this.casFrom(id, [item.status], to);
  }

  /** Compare-and-set: applies `to` only if the item is in one of `from`. */
  private casFrom(
    id: string,
    from: readonly RawItemStatus[],
    to: RawItemStatus,
  ): RawItem | undefined {
    const item = this.store.get(id);
    if (!item || !from.includes(item.status)) {
      return undefined;
    }
    const updated: RawItem = {
      ...item,
      status: to,
      updatedAt: new Date().toISOString(),
    };
    this.store.set(id, updated);
    return updated;
  }
}

/** Maps an ingest payload to the row shape (publishedAt ISO → Date, null-safe). */
function toRawItemInsertValues(input: CreateRawItemInput) {
  return {
    sourceType: input.sourceType,
    sourceUrl: input.sourceUrl,
    title: input.title,
    summary: input.summary,
    publishedAt: input.publishedAt ? new Date(input.publishedAt) : null,
    tags: input.tags,
  };
}

/** Maps a persisted row to the domain entity (timestamps → ISO, null-safe). */
export function toRawItemEntity(row: RawItemRow): RawItem {
  return {
    id: row.id,
    sourceType: row.sourceType,
    sourceUrl: row.sourceUrl,
    title: row.title,
    summary: row.summary,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    tags: row.tags,
    status: row.status,
    createdAt:
      row.createdAt?.toISOString() ??
      logMissingTimestamp("RawItem", row.id, "createdAt"),
    updatedAt:
      row.updatedAt?.toISOString() ??
      logMissingTimestamp("RawItem", row.id, "updatedAt"),
  };
}

/** Postgres adapter backed by Drizzle. */
export class PostgresRawItemRepository implements RawItemRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async create(input: CreateRawItemInput): Promise<RawItem> {
    const rows = await this.db
      .insert(rawItems)
      .values(toRawItemInsertValues(input))
      .returning();
    return toRawItemEntity(rows[0]);
  }

  async ingest(input: CreateRawItemInput): Promise<RawItem | undefined> {
    const rows = await this.db
      .insert(rawItems)
      .values(toRawItemInsertValues(input))
      // Scope the no-op to the sourceUrl unique key (the dedup target), not any
      // future unique constraint on the table.
      .onConflictDoNothing({ target: rawItems.sourceUrl })
      .returning();
    return rows[0] ? toRawItemEntity(rows[0]) : undefined;
  }

  async findById(id: string): Promise<RawItem | undefined> {
    const rows = await this.db
      .select()
      .from(rawItems)
      .where(eq(rawItems.id, id));
    return rows[0] ? toRawItemEntity(rows[0]) : undefined;
  }

  async findAll(): Promise<RawItem[]> {
    const rows = await this.db.select().from(rawItems);
    return rows.map(toRawItemEntity);
  }

  async findByStatus(status: RawItemStatus): Promise<RawItem[]> {
    const rows = await this.db
      .select()
      .from(rawItems)
      .where(eq(rawItems.status, status));
    return rows.map(toRawItemEntity);
  }

  async queue(id: string): Promise<RawItem | undefined> {
    return this.casFrom(id, ["new"], nextState("rawItem", "new", "queue"));
  }

  async ideate(id: string): Promise<RawItem | undefined> {
    return this.casFrom(
      id,
      ["queued"],
      nextState("rawItem", "queued", "ideate"),
    );
  }

  /**
   * Two-step CAS: read the row's actual status, resolve the discard target
   * from it (never assumed), then apply the atomic single-status compare-and-
   * set. If a concurrent writer changes the row between the read and the
   * write, the final `UPDATE ... WHERE status = <status read>` matches no row
   * and this resolves to `undefined` (same conflict semantics as any other
   * CAS miss) — never a mis-targeted transition.
   */
  async discard(id: string): Promise<RawItem | undefined> {
    const rows = await this.db
      .select()
      .from(rawItems)
      .where(eq(rawItems.id, id));
    const current = rows[0];
    if (!current) {
      return undefined;
    }
    const to = resolveDiscardTarget(current.status);
    if (to === undefined) {
      return undefined;
    }
    return this.casFrom(id, [current.status], to);
  }

  /** Atomic compare-and-set on `status` (optimistic concurrency, spec §2.4). */
  private async casFrom(
    id: string,
    from: readonly RawItemStatus[],
    to: RawItemStatus,
  ): Promise<RawItem | undefined> {
    const rows = await this.db
      .update(rawItems)
      .set({ status: to, updatedAt: new Date() })
      .where(and(eq(rawItems.id, id), inArray(rawItems.status, [...from])))
      .returning();
    return rows[0] ? toRawItemEntity(rows[0]) : undefined;
  }
}

/**
 * Returns the RawItem repository for the active persistence mode (no silent
 * fallback): Postgres when configured, in-memory only in explicit test mode.
 */
export function getRawItemRepository(): RawItemRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresRawItemRepository(getDb());
  }
  return new InMemoryRawItemRepository(getDatabase().rawItems);
}
