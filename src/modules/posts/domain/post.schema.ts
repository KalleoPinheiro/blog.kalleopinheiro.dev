import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

extendZodWithOpenApi(z);

/**
 * Canonical category keys for a Post — the source of truth for both
 * `categoryKeySchema` and the `post_category` DB enum (`schema/posts.ts`).
 * The UI (`src/lib/posts.ts`) consumes the derived `CategoryKey` type.
 */
export const CATEGORY_KEYS = ["ia", "prompt", "dev", "arch", "ts"] as const;

export const categoryKeySchema = z
  .enum(CATEGORY_KEYS)
  .openapi({ description: "Editorial category of the post", example: "dev" });

/**
 * Editable content of a Post — the fields an author controls. Server-managed
 * fields (id, timestamps) are added by {@link postSchema}.
 */
export const postContentSchema = z
  .object({
    slug: z
      .string()
      .min(1)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be kebab-case")
      .openapi({ example: "rsc-mental-model" }),
    category: categoryKeySchema,
    title: z
      .string()
      .min(1)
      .openapi({ example: "A honest mental model for RSC" }),
    excerpt: z
      .string()
      .min(1)
      .openapi({ example: "RSC is not just server rendering." }),
    date: z.string().min(1).openapi({ example: "12 Mai 2026" }),
    readMin: z.int().positive().openapi({ example: 11 }),
    author: z.string().min(1).openapi({ example: "Kalleo Pinheiro" }),
    featured: z.boolean().optional().openapi({ example: true }),
    coverImageUrl: z
      .url()
      .nullable()
      .optional()
      .openapi({ example: "https://cdn.example.com/cover.png" }),
    tags: z.array(z.string().min(1)).openapi({ example: ["React", "Next.js"] }),
  })
  .openapi("PostContent");

/**
 * A fully persisted Post entity, including server-managed identity and audit
 * timestamps.
 */
export const postSchema = postContentSchema
  .extend({
    id: z.uuid().openapi({ example: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c" }),
    // Server-managed (Fase 5, B6): set once the LinkedIn cross-post succeeds,
    // so a retry never reposts (keyed by Post, mirrors coverImageUrl's guard).
    linkedinCrossPostedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso
      .datetime()
      .openapi({ example: "2026-05-12T10:00:00.000Z" }),
    updatedAt: z.iso
      .datetime()
      .openapi({ example: "2026-05-12T10:00:00.000Z" }),
  })
  .openapi("Post");

/** Payload accepted when creating a Post. */
export const createPostSchema = postContentSchema.openapi("CreatePostInput");

/** Payload accepted when updating a Post — every content field is optional. */
export const updatePostSchema = postContentSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "at least one field must be provided",
  })
  .openapi("UpdatePostInput");

/** Path parameter shape for routes addressing a single Post. */
export const idParamSchema = z.object({
  id: z.uuid().openapi({
    description: "Post identifier",
    example: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
  }),
});

/** Query parameters accepted by the list endpoint. */
export const listPostsQuerySchema = z.object({
  category: categoryKeySchema.optional(),
  tag: z.string().min(1).optional(),
  q: z.string().min(1).optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  offset: z.coerce.number().int().nonnegative().optional(),
});

/** Health probe payload. `degraded` means liveness is fine but a dependency
 * (the database) is unreachable. */
export const healthcheckSchema = z
  .object({
    status: z.enum(["ok", "degraded"]),
    uptimeSeconds: z.number().nonnegative(),
    timestamp: z.iso.datetime(),
    database: z.object({
      status: z.enum(["ok", "error"]),
      mode: z.enum(["postgres", "in-memory"]),
    }),
  })
  .openapi("Healthcheck");
