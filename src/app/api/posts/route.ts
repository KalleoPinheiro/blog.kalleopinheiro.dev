import type { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/posts/api/http";
import { createPost, listPosts } from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import {
  createPostSchema,
  listPostsQuerySchema,
} from "@/modules/posts/domain/post.schema";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest): Response {
  const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = listPostsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const posts = listPosts(getPostRepository(), parsed.data);
  return jsonOk(posts);
}

export async function POST(request: Request): Promise<Response> {
  const body = await readJsonBody(request);
  if (!body.ok) {
    return jsonError("Malformed JSON body", 400);
  }
  const parsed = createPostSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const created = createPost(getPostRepository(), parsed.data);
  return jsonOk(created, 201);
}
