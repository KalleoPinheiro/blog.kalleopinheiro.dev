import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import {
  RAW_ITEM_SOURCE_TYPES,
  RAW_ITEM_STATUSES,
} from "@/modules/curation/domain/raw-item.schema";

/** Enums derived from the domain source of truth (raw-item.schema.ts). */
export const rawItemSourceType = pgEnum(
  "raw_item_source_type",
  RAW_ITEM_SOURCE_TYPES,
);
export const rawItemStatus = pgEnum("raw_item_status", RAW_ITEM_STATUSES);

/**
 * Discovered external content (spec §1.1). `source_url` is unique (ingest
 * upserts on the canonicalized value); `summary`/`published_at` are nullable.
 */
export const rawItems = pgTable(
  "raw_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceType: rawItemSourceType("source_type").notNull(),
    sourceUrl: text("source_url").notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    tags: text("tags").array().notNull(),
    status: rawItemStatus("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // The ingest→ideate handoff lists by status (e.g. `queued`); index it so the
    // queue scan does not grow with discarded/ideated history.
    index("raw_items_status_idx").on(table.status),
  ],
);

export type RawItemRow = typeof rawItems.$inferSelect;
export type RawItemInsert = typeof rawItems.$inferInsert;
