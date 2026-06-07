import { z } from "zod";

/** Lifecycle states (terminal: `rejected`, `drafted`). */
export const PROPOSAL_STATUSES = [
  "pending",
  "approved",
  "drafted",
  "rejected",
  "revision_requested",
] as const;
export const proposalStatusSchema = z.enum(PROPOSAL_STATUSES);

/** Editable proposal content the Ideate routine submits. */
export const proposalContentSchema = z.object({
  rawItemId: z.uuid().nullable(),
  title: z.string().min(1),
  angle: z.string().min(1),
  targetAudience: z.string().min(1),
  outline: z.array(z.string().min(1)).min(2),
});

/** A fully persisted Proposal (spec §1.2). */
export const proposalSchema = proposalContentSchema
  .extend({
    id: z.uuid(),
    status: proposalStatusSchema,
    revisionNotes: z.string().nullable(),
    reviewedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .refine(
    (proposal) =>
      proposal.status !== "revision_requested" ||
      (proposal.revisionNotes !== null && proposal.revisionNotes.length > 0),
    {
      message: "revisionNotes is required when status is revision_requested",
      path: ["revisionNotes"],
    },
  );

/** Payload accepted when creating a Proposal. */
export const createProposalSchema = proposalContentSchema;
