import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { CATEGORY_KEYS } from "@/modules/posts/domain/post.schema";

/** Editorial categories — derived from the same source of truth as `categoryKeySchema`. */
export const postCategory = pgEnum("post_category", CATEGORY_KEYS);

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
  coverImageUrl: text("cover_image_url"),
  tags: text("tags").array().notNull(),
  linkedinCrossPostedAt: timestamp("linkedin_cross_posted_at", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type PostRow = typeof posts.$inferSelect;
export type PostInsert = typeof posts.$inferInsert;
