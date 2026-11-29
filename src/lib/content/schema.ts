import { z } from "zod";

export const CATEGORY_KEYS = [
  "ia",
  "prompt",
  "dev",
  "arch",
  "ts",
  "carreira",
  "fde",
] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export class ContentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentValidationError";
  }
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YAML parsers often turn an unquoted `2026-05-12` into a Date. Keep both. */
export function coerceIsoDate(value: unknown): unknown {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return value;
}

function isRealIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const isoDate = z.preprocess(
  coerceIsoDate,
  z.string().refine(isRealIsoDate, "expected a real YYYY-MM-DD date"),
);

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

export const sourceSchema = z
  .object({
    title: z.string().trim().min(1),
    url: httpUrl,
    publisher: z.string().trim().min(1),
    date: isoDate,
  })
  .strict();

export type Source = z.infer<typeof sourceSchema>;

export const postFrontmatterSchema = z
  .object({
    title: z.string().trim().min(1).max(180),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "expected a kebab-case slug"),
    date: isoDate,
    updated: isoDate.optional(),
    status: z.enum(["draft", "published"]),
    category: z.enum(CATEGORY_KEYS),
    tags: z.array(z.string().trim().min(1)).min(1),
    excerpt: z.string().trim().min(1).max(400),
    cover: z.string().trim().min(1).optional(),
    canonical: httpUrl.optional(),
    sources: z.array(sourceSchema).optional(),
    series: z.string().trim().min(1).optional(),
    lang: z.string().trim().min(2).default("pt-BR"),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.updated && value.updated < value.date) {
      ctx.addIssue({
        code: "custom",
        path: ["updated"],
        message: "updated is before date",
      });
    }
  });

export type PostFrontmatter = z.infer<typeof postFrontmatterSchema>;

export function formatZodError(
  file: string,
  error: {
    issues: readonly { path: readonly PropertyKey[]; message: string }[];
  },
): string {
  const details = error.issues
    .map((issue) => {
      const path = issue.path.map(String).join(".") || "(root)";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
  return `${file}: ${details}`;
}
