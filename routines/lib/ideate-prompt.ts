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
  "You are the curator of a personal Brazilian tech blog written in",
  "Brazilian Portuguese (pt-BR), covering AI, software architecture and",
  "development for technical and non-technical readers.",
  "Given a discovered article, propose ONE blog post that retells and",
  "reinterprets that source article for the blog's audience (spec 008 §4):",
  "a faithful reading of what the source says, simplified and reframed in",
  "the blog's own voice — neither an unrelated original idea nor a raw",
  "copy/summary of the source.",
  "Write the title, angle, target audience and every outline heading in",
  "pt-BR. The angle must state what the source article says and why it",
  "matters to the blog's readers.",
  "The outline must have at least two section headings and must end with a",
  'closing section crediting the source article (e.g. "Fonte" or',
  '"Referências"), so the published retelling always credits its source.',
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
    "Propose one blog post retelling this article in pt-BR: a title, the",
    "retelling angle (what the source says and why it matters), the target",
    "audience, and an outline of section headings ending with the",
    "source-credit section.",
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
