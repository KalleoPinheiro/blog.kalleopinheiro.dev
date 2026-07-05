import { z } from "zod";
import { CATEGORY_KEYS } from "@/modules/posts/domain/post.schema";
import type { Generated } from "./budget";
import type { DraftPayload, Proposal } from "./routines-client";

/**
 * The content the model writes for a draft — everything in the server's
 * `createDraftSchema` except `proposalId` (set from the source proposal) and
 * `slug` (derived deterministically from the title via {@link slugify}).
 * `category` is constrained to the Post category keys here (and in the
 * structured-output JSON schema derived from this): publish validates against
 * that enum, so a free-form value would only fail at publish time (409 for the
 * admin), long after the model call.
 */
export const draftWriteSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  excerpt: z.string().min(1),
  tags: z.array(z.string().min(1)),
  category: z.enum(CATEGORY_KEYS),
  coverImagePrompt: z.string().nullable(),
});

/** A model-written draft (no `proposalId`/`slug`). */
export type DraftWrite = z.infer<typeof draftWriteSchema>;

/** Writes a {@link DraftWrite} from an approved proposal, reporting the tokens
 * the model call consumed (Phase F budget). Injectable. */
export type GenerateDraft = (
  proposal: Proposal,
) => Promise<Generated<DraftWrite>>;

/** A Bearer/`messages` system + user prompt pair. */
export interface DraftPrompt {
  readonly system: string;
  readonly user: string;
}

/**
 * Converts a title to a kebab-case slug that satisfies the server's
 * `draftSlugSchema` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`): strips diacritics, lowercases,
 * collapses any run of non-alphanumerics to a single hyphen, and trims hyphens.
 * Falls back to `"post"` when nothing printable survives (slug uniqueness is
 * enforced only at publish, so a generic fallback is safe here).
 */
export function slugify(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : "post";
}

const SYSTEM_PROMPT = [
  "You are a senior engineer writing an in-depth technical blog post in",
  "Markdown for a personal engineering blog.",
  "Write the full post body from the approved proposal — follow its angle and",
  "outline, but expand each section with real depth, examples, and a clear",
  "narrative. Favour concrete evidence, code, and trade-offs over",
  "unsubstantiated personal opinion. Also write a one-paragraph excerpt, a",
  "category, tags, and an optional cover-image prompt (or null if none fits).",
  `The category MUST be one of: ${CATEGORY_KEYS.join(", ")}`,
  "(ia = AI/LLMs, prompt = prompt engineering, dev = general development,",
  "arch = software architecture, ts = TypeScript).",
].join(" ");

/**
 * Builds the enrichment prompt for an approved proposal. Pure and deterministic
 * so the wording is unit-tested without calling the model; the SDK call lives in
 * the entrypoint (`routines/enrich.ts`).
 */
export function buildDraftPrompt(proposal: Proposal): DraftPrompt {
  const outline = proposal.outline.map((s) => `- ${s}`).join("\n");
  const user = [
    `Proposal title: ${proposal.title}`,
    `Angle: ${proposal.angle}`,
    `Target audience: ${proposal.targetAudience}`,
    "Outline:",
    outline,
    "",
    "Write the full Markdown post body, an excerpt, a category, tags, and a",
    "cover-image prompt (or null).",
  ].join("\n");

  return { system: SYSTEM_PROMPT, user };
}

/** Validates a model response against {@link draftWriteSchema}. */
export function parseDraftWrite(raw: unknown): DraftWrite {
  return draftWriteSchema.parse(raw);
}

/**
 * Composes the full draft payload from the source proposal and the model's
 * write: carries the `proposalId` (for the G2 consume) and derives the `slug`
 * from the written title.
 */
export function toDraftPayload(
  proposal: Proposal,
  write: DraftWrite,
): DraftPayload {
  return {
    proposalId: proposal.id,
    slug: slugify(write.title),
    title: write.title,
    content: write.content,
    excerpt: write.excerpt,
    tags: write.tags,
    category: write.category,
    coverImagePrompt: write.coverImagePrompt,
  };
}
