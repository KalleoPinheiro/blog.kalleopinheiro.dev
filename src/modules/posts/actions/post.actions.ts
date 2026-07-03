"use server";

import type { z } from "zod";
import { requireAdminSession } from "@/modules/auth/services/session";
import { formatZodError } from "@/modules/shared/http/http";
import {
  createPost,
  getPost,
  listPosts,
  removePost,
  updatePost,
} from "../api/post.controller";
import { getPostRepository } from "../data/post.repository";
import {
  createPostSchema,
  idParamSchema,
  listPostsQuerySchema,
  updatePostSchema,
} from "../domain/post.schema";
import type {
  ApiError,
  ApiResult,
  CreatePostInput,
  ListPostsQuery,
  Post,
  UpdatePostInput,
} from "../domain/post.types";

/** Error branch of `ApiResult`, generic-free so it fits any `ApiResult<T>`. */
function apiError(message: string): { success: false; error: ApiError } {
  return { success: false as const, error: { message } };
}

/** Error branch built from a Zod validation failure. */
function zodApiError(error: z.ZodError): { success: false; error: ApiError } {
  const { message, issues } = formatZodError(error);
  return { success: false as const, error: { message, issues } };
}

/** Generic error message for unexpected repository/database failures. */
const UNEXPECTED_ERROR = apiError("Unexpected error");

const UNAUTHORIZED = apiError("Unauthorized");
const NOT_FOUND = apiError("Post not found");

/**
 * Server Actions calling the controller directly (P5, Fase 11) — a Server
 * Action is already an RPC boundary of its own (invocable independent of the
 * `/api/posts` HTTP routes), so it no longer needs to loop back through
 * `fetch()` to reach the same controller; that was a same-process HTTP
 * round-trip with double JSON serialization and a redundant `x-forwarded-*`
 * base-URL reconstruction. Zod validation is kept here (same schemas the
 * routes use) since this remains a network-reachable boundary.
 */
export async function listPostsAction(
  query: ListPostsQuery = {},
): Promise<ApiResult<Post[]>> {
  const parsed = listPostsQuerySchema.safeParse(query);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }
  const posts = await listPosts(getPostRepository(), parsed.data);
  return { success: true, data: posts };
}

export async function getPostAction(id: string): Promise<ApiResult<Post>> {
  const parsed = idParamSchema.safeParse({ id });
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }
  const post = await getPost(getPostRepository(), parsed.data.id);
  return post ? { success: true, data: post } : NOT_FOUND;
}

export async function createPostAction(
  input: CreatePostInput,
): Promise<ApiResult<Post>> {
  if (!(await requireAdminSession())) {
    return UNAUTHORIZED;
  }
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }
  try {
    const created = await createPost(getPostRepository(), parsed.data);
    return { success: true, data: created };
  } catch {
    return UNEXPECTED_ERROR;
  }
}

export async function updatePostAction(
  id: string,
  patch: UpdatePostInput,
): Promise<ApiResult<Post>> {
  if (!(await requireAdminSession())) {
    return UNAUTHORIZED;
  }
  const parsedId = idParamSchema.safeParse({ id });
  if (!parsedId.success) {
    return zodApiError(parsedId.error);
  }
  const parsedPatch = updatePostSchema.safeParse(patch);
  if (!parsedPatch.success) {
    return zodApiError(parsedPatch.error);
  }
  try {
    const updated = await updatePost(
      getPostRepository(),
      parsedId.data.id,
      parsedPatch.data,
    );
    return updated ? { success: true, data: updated } : NOT_FOUND;
  } catch {
    return UNEXPECTED_ERROR;
  }
}

export async function deletePostAction(id: string): Promise<ApiResult<null>> {
  if (!(await requireAdminSession())) {
    return UNAUTHORIZED;
  }
  const parsed = idParamSchema.safeParse({ id });
  if (!parsed.success) {
    return zodApiError(parsed.error);
  }
  try {
    const removed = await removePost(getPostRepository(), parsed.data.id);
    return removed ? { success: true, data: null } : NOT_FOUND;
  } catch {
    return UNEXPECTED_ERROR;
  }
}
