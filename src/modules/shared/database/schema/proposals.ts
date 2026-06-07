import { pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { PROPOSAL_STATUSES } from "@/modules/curation/domain/proposal.schema";
import { rawItems } from "./raw-items";

/** Status enum derived from the domain source of truth (proposal.schema.ts). */
export const proposalStatus = pgEnum("proposal_status", PROPOSAL_STATUSES);

/**
 * Ideation proposals awaiting admin review (spec §1.2). `raw_item_id` is a
 * nullable FK (null when originated manually); ON DELETE SET NULL keeps a
 * proposal if its source item is removed. `reviewed_at`/`revision_notes` are
 * managed by the review transitions, never set on creation.
 */
export const proposals = pgTable("proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  rawItemId: uuid("raw_item_id").references(() => rawItems.id, {
    onDelete: "set null",
  }),
  title: text("title").notNull(),
  angle: text("angle").notNull(),
  targetAudience: text("target_audience").notNull(),
  outline: text("outline").array().notNull(),
  status: proposalStatus("status").notNull().default("pending"),
  revisionNotes: text("revision_notes"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type ProposalRow = typeof proposals.$inferSelect;
export type ProposalInsert = typeof proposals.$inferInsert;
