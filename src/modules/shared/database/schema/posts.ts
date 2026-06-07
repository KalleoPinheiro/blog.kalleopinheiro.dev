import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** Editorial categories — kept in sync with `categoryKeySchema` (post.schema.ts). */
export const postCategory = pgEnum("post_category", [
  "ia",
  "prompt",
  "dev",
  "arch",
  "ts",
]);

/**
 * Posts table. `date` is the author-facing display string (e.g. "12 Mai 2026"),
 * distinct from the audit timestamps; `tags` is a text array. Mirrors the
 * `Post` domain type (post.schema.ts).
 */
export const posts = pgTable("posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  category: postCategory("category").notNull(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull(),
  date: text("date").notNull(),
  readMin: integer("read_min").notNull(),
  author: text("author").notNull(),
  featured: boolean("featured").notNull().default(false),
  tags: text("tags").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type PostRow = typeof posts.$inferSelect;
export type PostInsert = typeof posts.$inferInsert;
