import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import {
  createPostSchema,
  healthcheckSchema,
  idParamSchema,
  listPostsQuerySchema,
  postSchema,
  updatePostSchema,
} from "../domain/post.schema";

const POSTS_TAG = "Posts";
const HEALTH_TAG = "Health";

function successEnvelope<TSchema extends z.ZodType>(dataSchema: TSchema) {
  return z.object({ success: z.literal(true), data: dataSchema });
}

const errorEnvelopeSchema = z
  .object({
    success: z.literal(false),
    error: z.object({
      message: z.string(),
      issues: z
        .array(z.object({ path: z.string(), message: z.string() }))
        .optional(),
    }),
  })
  .openapi("ErrorResponse");

/** Builds an OpenAPIRegistry populated with every schema and route definition. */
export function buildRegistry(): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();
  const postEnvelope = registry.register(
    "PostResponse",
    successEnvelope(postSchema),
  );
  const postListEnvelope = registry.register(
    "PostListResponse",
    successEnvelope(z.array(postSchema)),
  );
  registry.register("ErrorResponse", errorEnvelopeSchema);

  registry.registerPath({
    method: "get",
    path: "/api/healthcheck",
    tags: [HEALTH_TAG],
    summary: "Liveness probe",
    responses: {
      200: {
        description: "Service is healthy",
        content: { "application/json": { schema: healthcheckSchema } },
      },
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/posts",
    tags: [POSTS_TAG],
    summary: "List posts",
    request: { query: listPostsQuerySchema },
    responses: {
      200: {
        description: "A filtered, paginated list of posts",
        content: { "application/json": { schema: postListEnvelope } },
      },
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/posts",
    tags: [POSTS_TAG],
    summary: "Create a post",
    request: {
      body: { content: { "application/json": { schema: createPostSchema } } },
    },
    responses: {
      201: {
        description: "Post created",
        content: { "application/json": { schema: postEnvelope } },
      },
      400: {
        description: "Validation failed",
        content: { "application/json": { schema: errorEnvelopeSchema } },
      },
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/posts/{id}",
    tags: [POSTS_TAG],
    summary: "Get a post by id",
    request: { params: idParamSchema },
    responses: {
      200: {
        description: "The requested post",
        content: { "application/json": { schema: postEnvelope } },
      },
      404: {
        description: "Post not found",
        content: { "application/json": { schema: errorEnvelopeSchema } },
      },
    },
  });

  for (const method of ["put", "patch"] as const) {
    registry.registerPath({
      method,
      path: "/api/posts/{id}",
      tags: [POSTS_TAG],
      summary: method === "put" ? "Replace a post" : "Partially update a post",
      request: {
        params: idParamSchema,
        body: { content: { "application/json": { schema: updatePostSchema } } },
      },
      responses: {
        200: {
          description: "Post updated",
          content: { "application/json": { schema: postEnvelope } },
        },
        404: {
          description: "Post not found",
          content: { "application/json": { schema: errorEnvelopeSchema } },
        },
      },
    });
  }

  registry.registerPath({
    method: "delete",
    path: "/api/posts/{id}",
    tags: [POSTS_TAG],
    summary: "Delete a post",
    request: { params: idParamSchema },
    responses: {
      204: { description: "Post deleted" },
      404: {
        description: "Post not found",
        content: { "application/json": { schema: errorEnvelopeSchema } },
      },
    },
  });

  return registry;
}
