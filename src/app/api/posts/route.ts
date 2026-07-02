import type { NextRequest } from "next/server";
import { requireAdminSession } from "@/modules/auth/services/session";
import { createPost, listPosts } from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import {
  createPostSchema,
  listPostsQuerySchema,
} from "@/modules/posts/domain/post.schema";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = listPostsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const posts = await listPosts(getPostRepository(), parsed.data);
  return jsonOk(posts);
}

export async function POST(request: Request): Promise<Response> {
  const session = await requireAdminSession();
  if (!session) {
    return jsonError("Unauthorized", 401);
  }
  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.reason === "too_large"
      ? jsonError("Payload too large", 413)
      : jsonError("Malformed JSON body", 400);
  }
  const parsed = createPostSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const created = await createPost(getPostRepository(), parsed.data);
  return jsonOk(created, 201);
}
