import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
import { ContentValidationError, formatZodError } from "./schema";

/**
 * Reference list for the external content radar. Nothing in the site renders
 * this file — `scripts/validate-content.ts` only checks that it stays valid.
 */
const httpUrl = z
  .string()
  .trim()
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "expected an http(s) URL");

export const sourcesSchema = z
  .object({
    feeds: z
      .object({
        labs: z.array(httpUrl).min(1),
        cloud: z.array(httpUrl).min(1),
        dev_platforms: z.array(httpUrl).min(1),
        eng_blogs: z.array(httpUrl).min(1),
        curation: z.array(httpUrl).min(1),
      })
      .strict(),
    x_accounts: z.array(z.string().regex(/^[A-Za-z0-9_]+$/)).min(1),
  })
  .strict();

export type SourcesDocument = z.infer<typeof sourcesSchema>;

export function parseSources(raw: string): SourcesDocument {
  let data: unknown;
  try {
    data = parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ContentValidationError(`content/sources.yml: ${message}`);
  }
  const result = sourcesSchema.safeParse(data);
  if (!result.success) {
    throw new ContentValidationError(
      formatZodError("content/sources.yml", result.error),
    );
  }
  return result.data;
}

export function loadSourcesFile(filePath: string): SourcesDocument {
  return parseSources(readFileSync(filePath, "utf8"));
}
