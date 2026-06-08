import { z } from "zod";

/** Lifecycle states (terminal: `published`). */
export const DRAFT_STATUSES = [
  "pending",
  "edit_requested",
  "approved",
  "published",
] as const;
export const draftStatusSchema = z.enum(DRAFT_STATUSES);

/**
 * Candidate slug. Uniqueness is enforced at publish time (spec §2.5), never at
 * draft creation, so this only validates the kebab-case shape.
 */
const draftSlugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case");

/**
 * Enriched draft content. `category` is a free string here (spec §1.3); it is
 * validated against the Post categories only at publish.
 */
export const draftContentSchema = z.object({
  proposalId: z.uuid(),
  title: z.string().min(1),
  slug: draftSlugSchema,
  content: z.string().min(1),
  excerpt: z.string().min(1),
  tags: z.array(z.string().min(1)),
  category: z.string().min(1),
  coverImagePrompt: z.string().nullable(),
});

/** A fully persisted Draft (spec §1.3). */
export const draftSchema = draftContentSchema
  .extend({
    id: z.uuid(),
    status: draftStatusSchema,
    editNotes: z.string().nullable(),
    approvedAt: z.iso.datetime().nullable(),
    publishedPostId: z.uuid().nullable(),
    // Server-managed: generated from coverImagePrompt at the draft stage (G11,
    // Phase 6); null until then. Carried to the Post on publish.
    coverImageUrl: z.url().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .refine(
    (draft) =>
      draft.status !== "edit_requested" ||
      (draft.editNotes !== null && draft.editNotes.length > 0),
    {
      message: "editNotes is required when status is edit_requested",
      path: ["editNotes"],
    },
  )
  .refine(
    // publishedPostId may be set only once the draft is published.
    (draft) => draft.publishedPostId === null || draft.status === "published",
    {
      message: "publishedPostId may be set only when status is published",
      path: ["publishedPostId"],
    },
  );

/** Payload accepted when creating a Draft. */
export const createDraftSchema = draftContentSchema;
