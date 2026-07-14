import { eq } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type CmsGlobalRow,
  cmsGlobals,
} from "@/modules/shared/database/schema/cms";
import type { StoredCmsGlobal } from "./stored.types";

/** Persistence port for Globals (singleton documents keyed by slug). */
export interface CmsGlobalRepository {
  find(slug: string): Promise<StoredCmsGlobal | undefined>;
  upsert(
    slug: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsGlobal>;
}

/** In-memory adapter backed by the shared Map "table". */
export class InMemoryCmsGlobalRepository implements CmsGlobalRepository {
  constructor(private readonly store: Map<string, StoredCmsGlobal>) {}

  async find(slug: string): Promise<StoredCmsGlobal | undefined> {
    return this.store.get(slug);
  }

  async upsert(
    slug: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsGlobal> {
    const global: StoredCmsGlobal = {
      slug,
      data,
      updatedAt: new Date().toISOString(),
    };
    this.store.set(slug, global);
    return global;
  }
}

function toStoredGlobal(row: CmsGlobalRow): StoredCmsGlobal {
  return {
    slug: row.slug,
    data: row.data,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Postgres adapter backed by Drizzle (same port — DIP). */
export class PostgresCmsGlobalRepository implements CmsGlobalRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async find(slug: string): Promise<StoredCmsGlobal | undefined> {
    const rows = await this.db
      .select()
      .from(cmsGlobals)
      .where(eq(cmsGlobals.slug, slug));
    return rows[0] ? toStoredGlobal(rows[0]) : undefined;
  }

  async upsert(
    slug: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsGlobal> {
    const rows = await this.db
      .insert(cmsGlobals)
      .values({ slug, data: { ...data }, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: cmsGlobals.slug,
        set: { data: { ...data }, updatedAt: new Date() },
      })
      .returning();
    return toStoredGlobal(rows[0]);
  }
}

/** Repository for the active persistence mode (no silent fallback). */
export function getCmsGlobalRepository(): CmsGlobalRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresCmsGlobalRepository(getDb());
  }
  return new InMemoryCmsGlobalRepository(getDatabase().cmsGlobals);
}
