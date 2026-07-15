import { eq } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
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

/** Returns the CMS global repository (Postgres, the only adapter — spec §7). */
export function getCmsGlobalRepository(): CmsGlobalRepository {
  return new PostgresCmsGlobalRepository(getDb());
}
