import { z } from "zod";

/** Where an item was discovered (spec §1.1). */
export const RAW_ITEM_SOURCE_TYPES = [
  "rss",
  "twitter",
  "linkedin",
  "manual",
  "devto",
  "hackernews",
] as const;
export const rawItemSourceTypeSchema = z.enum(RAW_ITEM_SOURCE_TYPES);

/** Lifecycle states (terminal: `ideated`, `discarded`). */
export const RAW_ITEM_STATUSES = [
  "new",
  "queued",
  "ideated",
  "discarded",
] as const;
export const rawItemStatusSchema = z.enum(RAW_ITEM_STATUSES);

/** Discovered content the Ingest routine writes (server adds id/status/timestamps). */
export const rawItemContentSchema = z.object({
  sourceType: rawItemSourceTypeSchema,
  sourceUrl: z.url(),
  title: z.string().min(1),
  summary: z.string().nullable(),
  publishedAt: z.iso.datetime().nullable(),
  tags: z.array(z.string().min(1)),
});

/** A fully persisted RawItem (spec §1.1). */
export const rawItemSchema = rawItemContentSchema.extend({
  id: z.uuid(),
  status: rawItemStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Payload accepted when ingesting a RawItem. */
export const createRawItemSchema = rawItemContentSchema;
