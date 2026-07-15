import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Generic document store of the headless CMS (spec: docs/cms.md). Documents of
 * every collection live in one JSONB table — the collection *shape* is defined
 * in code (cms.config.ts), not in SQL, so adding a collection never needs a
 * migration (the Payload storage model, adapted to a single table).
 */
export const cmsDocuments = pgTable(
  "cms_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collection: text("collection").notNull(),
    data: jsonb("data").notNull().$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("cms_documents_collection_idx").on(table.collection)],
);

/** Version snapshots (and drafts) of CMS documents, newest first per parent. */
export const cmsVersions = pgTable(
  "cms_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collection: text("collection").notNull(),
    parentId: uuid("parent_id").notNull(),
    data: jsonb("data").notNull().$type<Record<string, unknown>>(),
    status: text("status").notNull().default("published"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("cms_versions_parent_idx").on(table.collection, table.parentId),
  ],
);

/** Singleton documents (Globals), keyed by slug. */
export const cmsGlobals = pgTable("cms_globals", {
  slug: text("slug").primaryKey(),
  data: jsonb("data").notNull().$type<Record<string, unknown>>(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type CmsDocumentRow = typeof cmsDocuments.$inferSelect;
export type CmsVersionRow = typeof cmsVersions.$inferSelect;
export type CmsGlobalRow = typeof cmsGlobals.$inferSelect;
