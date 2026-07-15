import { eq } from "drizzle-orm";
import { type DatabaseExecutor, getDb } from "@/modules/shared/database/client";
import {
  type CmsDocumentRow,
  cmsDocuments,
} from "@/modules/shared/database/schema/cms";
import type { StoredCmsDocument } from "./stored.types";

/**
 * Persistence port for CMS documents. Deliberately dumb: it stores and lists
 * raw documents per collection; where-filtering, sorting, pagination, and
 * localization are applied by the service on the *API view* of the data
 * (documents are schemaless JSONB — trade-off recorded in docs/cms.md §storage).
 */
export interface CmsDocumentRepository {
  list(collection: string): Promise<StoredCmsDocument[]>;
  findById(
    collection: string,
    id: string,
  ): Promise<StoredCmsDocument | undefined>;
  create(
    collection: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsDocument>;
  /** Replaces the whole data payload (the service merges beforehand). */
  update(
    collection: string,
    id: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsDocument | undefined>;
  delete(collection: string, id: string): Promise<boolean>;
}

/** Maps a Postgres row to the stored shape (timestamps → ISO strings). */
export function toStoredDocument(row: CmsDocumentRow): StoredCmsDocument {
  return {
    id: row.id,
    collection: row.collection,
    data: row.data,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Postgres adapter backed by Drizzle (same port — DIP). */
export class PostgresCmsDocumentRepository implements CmsDocumentRepository {
  constructor(private readonly db: DatabaseExecutor) {}

  async list(collection: string): Promise<StoredCmsDocument[]> {
    const rows = await this.db
      .select()
      .from(cmsDocuments)
      .where(eq(cmsDocuments.collection, collection));
    return rows.map(toStoredDocument);
  }

  async findById(
    collection: string,
    id: string,
  ): Promise<StoredCmsDocument | undefined> {
    const rows = await this.db
      .select()
      .from(cmsDocuments)
      .where(eq(cmsDocuments.id, id));
    const doc = rows[0] ? toStoredDocument(rows[0]) : undefined;
    return doc?.collection === collection ? doc : undefined;
  }

  async create(
    collection: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsDocument> {
    const rows = await this.db
      .insert(cmsDocuments)
      .values({ collection, data: { ...data } })
      .returning();
    return toStoredDocument(rows[0]);
  }

  async update(
    collection: string,
    id: string,
    data: Readonly<Record<string, unknown>>,
  ): Promise<StoredCmsDocument | undefined> {
    const rows = await this.db
      .update(cmsDocuments)
      .set({ data: { ...data }, updatedAt: new Date() })
      .where(eq(cmsDocuments.id, id))
      .returning();
    const doc = rows[0] ? toStoredDocument(rows[0]) : undefined;
    return doc?.collection === collection ? doc : undefined;
  }

  async delete(collection: string, id: string): Promise<boolean> {
    const existing = await this.findById(collection, id);
    if (!existing) {
      return false;
    }
    const rows = await this.db
      .delete(cmsDocuments)
      .where(eq(cmsDocuments.id, id))
      .returning({ id: cmsDocuments.id });
    return rows.length > 0;
  }
}

/** Returns the CMS document repository (Postgres, the only adapter — spec §7). */
export function getCmsDocumentRepository(): CmsDocumentRepository {
  return new PostgresCmsDocumentRepository(getDb());
}
