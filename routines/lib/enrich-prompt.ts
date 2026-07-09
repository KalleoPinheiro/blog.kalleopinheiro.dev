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

/** Extracted source-article text handed to the writer (spec 008 §5). */
export interface EnrichArticle {
  /** Plain text of the article body (possibly truncated). */
  readonly text: string;
  /** True when the text was cut at the extraction cap. */
  readonly truncated: boolean;
}

/**
 * Everything the enrich writer sees (spec 008 §5): the approved proposal, the
 * source article's URL when its raw item is known, and the extracted article
 * text when fetching succeeded. Both are `null`-able so a fetch failure
 * degrades to writing from the proposal alone instead of failing the item.
 */
export interface EnrichInput {
  readonly proposal: Proposal;
  readonly sourceUrl: string | null;
  readonly article: EnrichArticle | null;
}

/** Writes a {@link DraftWrite} from an enrich input, reporting the tokens
 * the model call consumed (Phase F budget). Injectable. */
export type GenerateDraft = (
  input: EnrichInput,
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
  "You are the author of a personal Brazilian tech blog. Write, in Brazilian",
  "Portuguese (pt-BR) and Markdown, a full blog post that retells the source",
  "article in the blog's own voice (spec 008 §4): simplified, professional",
  "and succinct, equally clear to technical and non-technical readers.",
  "Follow the approved proposal's angle and outline.",
  "Explain the source's ideas entirely in your own words — never copy or",
  "translate its sentences.",
  "Write like an experienced human author: vary sentence length and rhythm,",
  "prefer flowing prose over bullet-point listicles, open directly without",
  "formulaic introductions, avoid hedging filler and clichês, and never",
  "mention AI or that the text was generated.",
  'The post MUST end with a "Fonte" section crediting the source article',
  "with its link.",
  "Also write a one-paragraph excerpt in pt-BR, a category, tags, and an",
  "optional cover-image prompt (or null if none fits).",
  `The category MUST be one of: ${CATEGORY_KEYS.join(", ")}`,
  "(ia = AI/LLMs, prompt = prompt engineering, dev = general development,",
  "arch = software architecture, ts = TypeScript).",
].join(" ");

/** The source-material block of the user prompt, by input completeness. */
function sourceSection(input: EnrichInput): string[] {
  if (input.article) {
    return [
      `Source article URL: ${input.sourceUrl ?? "(unknown)"}`,
      input.article.truncated
        ? "Source article content (truncated at the extraction cap):"
        : "Source article content:",
      input.article.text,
    ];
  }
  if (input.sourceUrl) {
    return [
      `Source article URL: ${input.sourceUrl}`,
      "The source article content could not be fetched. Write from the",
      'proposal alone, and still credit the source URL in the "Fonte"',
      "section.",
    ];
  }
  return [
    "No source article is available for this proposal. Write from the",
    'proposal alone; credit any source it mentions in the "Fonte" section.',
  ];
}

/**
 * Builds the enrichment prompt for an approved proposal plus its fetched
 * source article (spec 008 §5). Pure and deterministic so the wording is
 * unit-tested without calling the model; the SDK call lives in the entrypoint
 * (`routines/enrich.ts`).
 */
export function buildDraftPrompt(input: EnrichInput): DraftPrompt {
  const { proposal } = input;
  const outline = proposal.outline.map((s) => `- ${s}`).join("\n");
  const user = [
    `Proposal title: ${proposal.title}`,
    `Angle: ${proposal.angle}`,
    `Target audience: ${proposal.targetAudience}`,
    "Outline:",
    outline,
    "",
    ...sourceSection(input),
    "",
    "Write the full pt-BR Markdown post body retelling the source, an",
    "excerpt, a category, tags, and a cover-image prompt (or null).",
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
