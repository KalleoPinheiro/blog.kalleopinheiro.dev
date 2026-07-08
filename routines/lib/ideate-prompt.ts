import { z } from "zod";
import type { Generated } from "./budget";
import type { RawItem } from "./routines-client";

/**
 * The content the model invents for a proposal — everything in the server's
 * `createProposalSchema` except `rawItemId` (which the routine sets from the
 * source item). Mirrors the server constraints (outline ≥ 2 entries) so the
 * structured-output parse and the server validation agree.
 */
export const proposalDraftSchema = z.object({
  title: z.string().min(1),
  angle: z.string().min(1),
  targetAudience: z.string().min(1),
  outline: z.array(z.string().min(1)).min(2),
});

/** A model-generated proposal draft (no `rawItemId`). */
export type ProposalDraft = z.infer<typeof proposalDraftSchema>;

/** Generates a {@link ProposalDraft} from a queued raw item, reporting the
 * tokens the model call consumed (Phase F budget). Injectable. */
export type GenerateProposal = (
  item: RawItem,
) => Promise<Generated<ProposalDraft>>;

/** A Bearer/`messages` system + user prompt pair. */
export interface ProposalPrompt {
  readonly system: string;
  readonly user: string;
}

const SYSTEM_PROMPT = [
  "You are a technical editor for a personal engineering blog.",
  "Given a discovered item (an article, post, or link), propose a single",
  "original blog post idea inspired by it — not a summary of the source.",
  "Choose a substantive, technical angle grounded in real engineering",
  "experience: concrete mechanisms, code, trade-offs, and measurable evidence.",
  "Avoid unsubstantiated personal opinion and hot takes; every claim should be",
  "defensible with reasoning or data.",
  "The outline must have at least two section headings.",
].join(" ");

/**
 * Builds the ideation prompt for a raw item. Pure and deterministic so the
 * wording is unit-tested without calling the model; the SDK call lives in the
 * entrypoint (`routines/ideate.ts`).
 */
export function buildProposalPrompt(item: RawItem): ProposalPrompt {
  const tags = item.tags.length > 0 ? item.tags.join(", ") : "none";
  const user = [
    `Source title: ${item.title}`,
    `Source URL: ${item.sourceUrl}`,
    `Source summary: ${item.summary ?? "(none provided)"}`,
    `Tags: ${tags}`,
    "",
    "Propose one blog post: a title, a unique angle/hook, the target",
    "audience, and an outline of section headings.",
  ].join("\n");

  return { system: SYSTEM_PROMPT, user };
}

/**
 * Validates a model response against {@link proposalDraftSchema}, throwing on a
 * malformed draft so the routine skips it instead of POSTing an invalid body.
 */
export function parseProposalDraft(raw: unknown): ProposalDraft {
  return proposalDraftSchema.parse(raw);
}
