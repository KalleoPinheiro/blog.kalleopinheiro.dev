import type { z } from "zod";
import type {
  createDraftSchema,
  draftSchema,
  draftStatusSchema,
} from "./draft.schema";
import type {
  createProposalSchema,
  proposalSchema,
  proposalStatusSchema,
} from "./proposal.schema";
import type {
  createPushSubscriptionSchema,
  pushSubscriptionSchema,
} from "./push-subscription.schema";
import type {
  createRawItemSchema,
  rawItemSchema,
  rawItemSourceTypeSchema,
  rawItemStatusSchema,
} from "./raw-item.schema";

export type RawItemSourceType = z.infer<typeof rawItemSourceTypeSchema>;
export type RawItemStatus = z.infer<typeof rawItemStatusSchema>;
export type RawItem = z.infer<typeof rawItemSchema>;
export type CreateRawItemInput = z.infer<typeof createRawItemSchema>;

export type ProposalStatus = z.infer<typeof proposalStatusSchema>;
export type Proposal = z.infer<typeof proposalSchema>;
export type CreateProposalInput = z.infer<typeof createProposalSchema>;

export type DraftStatus = z.infer<typeof draftStatusSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type CreateDraftInput = z.infer<typeof createDraftSchema>;

export type PushSubscription = z.infer<typeof pushSubscriptionSchema>;
export type CreatePushSubscriptionInput = z.infer<
  typeof createPushSubscriptionSchema
>;
