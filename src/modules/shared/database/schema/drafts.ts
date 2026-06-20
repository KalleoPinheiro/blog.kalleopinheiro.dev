import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { DRAFT_STATUSES } from "@/modules/curation/domain/draft.schema";
import { posts } from "./posts";
import { proposals } from "./proposals";

/** Status enum derived from the domain source of truth (draft.schema.ts). */
export const draftStatus = pgEnum("draft_status", DRAFT_STATUSES);

/**
 * Enriched, written drafts awaiting admin approval (spec §1.3). `proposal_id`
 * FK → proposals (cascade: a draft is meaningless without its proposal).
 * `slug` is only a candidate — uniqueness is enforced at publish (§2.5), never
 * here. `published_post_id` is set at publish (FK → posts, ON DELETE SET NULL).
 */
export const drafts = pgTable(
  "drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    content: text("content").notNull(),
    excerpt: text("excerpt").notNull(),
    tags: text("tags").array().notNull(),
    category: text("category").notNull(),
    coverImagePrompt: text("cover_image_prompt"),
    coverImageUrl: text("cover_image_url"),
    status: draftStatus("status").notNull().default("pending"),
    editNotes: text("edit_notes"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    publishedPostId: uuid("published_post_id").references(() => posts.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // Status drives the review-queue listing (findByStatus); proposal_id is an
    // unindexed FK used by the cascade and future joins.
    index("drafts_status_idx").on(table.status),
    index("drafts_proposal_id_idx").on(table.proposalId),
  ],
);

export type DraftRow = typeof drafts.$inferSelect;
export type DraftInsert = typeof drafts.$inferInsert;
