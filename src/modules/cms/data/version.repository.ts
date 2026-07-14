import { and, asc, desc, eq } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type CmsVersionRow,
  cmsVersions,
} from "@/modules/shared/database/schema/cms";
import type { DocumentStatus } from "../domain/document.types";
import type { StoredCmsVersion } from "./stored.types";

export interface CreateVersionInput {
  readonly collection: string;
  readonly parentId: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly status: DocumentStatus;
}

/** Persistence port for version snapshots (newest first per parent). */
export interface CmsVersionRepository {
  create(input: CreateVersionInput): Promise<StoredCmsVersion>;
  listByParent(
    collection: string,
    parentId: string,
  ): Promise<StoredCmsVersion[]>;
  findById(id: string): Promise<StoredCmsVersion | undefined>;
  /** Deletes the oldest versions beyond `max` for the parent. */
  prune(collection: string, parentId: string, max: number): Promise<void>;
  deleteByParent(collection: string, parentId: string): Promise<void>;
}

function newestFirst(a: StoredCmsVersion, b: StoredCmsVersion): number {
  return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
}

/** In-memory adapter backed by the shared Map "table". */
export class InMemoryCmsVersionRepository implements CmsVersionRepository {
  constructor(private readonly store: Map<string, StoredCmsVersion>) {}

  async create(input: CreateVersionInput): Promise<StoredCmsVersion> {
    const version: StoredCmsVersion = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.store.set(version.id, version);
    return version;
  }

  async listByParent(
    collection: string,
    parentId: string,
  ): Promise<StoredCmsVersion[]> {
    return Array.from(this.store.values())
      .filter(
        (version) =>
          version.collection === collection && version.parentId === parentId,
      )
      .sort(newestFirst);
  }

  async findById(id: string): Promise<StoredCmsVersion | undefined> {
    return this.store.get(id);
  }

  async prune(
    collection: string,
    parentId: string,
    max: number,
  ): Promise<void> {
    const versions = await this.listByParent(collection, parentId);
    for (const version of versions.slice(max)) {
      this.store.delete(version.id);
    }
  }

  async deleteByParent(collection: string, parentId: string): Promise<void> {
    const versions = await this.listByParent(collection, parentId);
    for (const version of versions) {
      this.store.delete(version.id);
    }
  }
}

function toStoredVersion(row: CmsVersionRow): StoredCmsVersion {
  return {
    id: row.id,
    collection: row.collection,
    parentId: row.parentId,
    data: row.data,
    status: row.status === "draft" ? "draft" : "published",
    createdAt: row.createdAt.toISOString(),
  };
}

/** Postgres adapter backed by Drizzle (same port — DIP). */
export class PostgresCmsVersionRepository implements CmsVersionRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async create(input: CreateVersionInput): Promise<StoredCmsVersion> {
    const rows = await this.db
      .insert(cmsVersions)
      .values({
        collection: input.collection,
        parentId: input.parentId,
        data: { ...input.data },
        status: input.status,
      })
      .returning();
    return toStoredVersion(rows[0]);
  }

  async listByParent(
    collection: string,
    parentId: string,
  ): Promise<StoredCmsVersion[]> {
    const rows = await this.db
      .select()
      .from(cmsVersions)
      .where(
        and(
          eq(cmsVersions.collection, collection),
          eq(cmsVersions.parentId, parentId),
        ),
      )
      .orderBy(desc(cmsVersions.createdAt), desc(cmsVersions.id));
    return rows.map(toStoredVersion);
  }

  async findById(id: string): Promise<StoredCmsVersion | undefined> {
    const rows = await this.db
      .select()
      .from(cmsVersions)
      .where(eq(cmsVersions.id, id));
    return rows[0] ? toStoredVersion(rows[0]) : undefined;
  }

  async prune(
    collection: string,
    parentId: string,
    max: number,
  ): Promise<void> {
    const rows = await this.db
      .select({ id: cmsVersions.id })
      .from(cmsVersions)
      .where(
        and(
          eq(cmsVersions.collection, collection),
          eq(cmsVersions.parentId, parentId),
        ),
      )
      .orderBy(asc(cmsVersions.createdAt), asc(cmsVersions.id));
    const excess = rows.length - max;
    for (const row of rows.slice(0, Math.max(excess, 0))) {
      await this.db.delete(cmsVersions).where(eq(cmsVersions.id, row.id));
    }
  }

  async deleteByParent(collection: string, parentId: string): Promise<void> {
    await this.db
      .delete(cmsVersions)
      .where(
        and(
          eq(cmsVersions.collection, collection),
          eq(cmsVersions.parentId, parentId),
        ),
      );
  }
}

/** Repository for the active persistence mode (no silent fallback). */
export function getCmsVersionRepository(): CmsVersionRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresCmsVersionRepository(getDb());
  }
  return new InMemoryCmsVersionRepository(getDatabase().cmsVersions);
}
