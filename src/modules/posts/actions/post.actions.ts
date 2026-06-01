"use server";

import { headers } from "next/headers";
import type {
  ApiResult,
  CreatePostInput,
  ListPostsQuery,
  Post,
  UpdatePostInput,
} from "../domain/post.types";

async function resolveBaseUrl(): Promise<string> {
  const headerList = await headers();
  const host =
    headerList.get("x-forwarded-host") ??
    headerList.get("host") ??
    "localhost:3000";
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}

function buildQueryString(query: ListPostsQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

async function requestJson<TData>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<TData>> {
  const baseUrl = await resolveBaseUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });

  if (response.status === 204) {
    return { success: true, data: null as TData };
  }
  return (await response.json()) as ApiResult<TData>;
}

export async function listPostsAction(
  query: ListPostsQuery = {},
): Promise<ApiResult<Post[]>> {
  return requestJson<Post[]>(`/api/posts${buildQueryString(query)}`);
}

export async function getPostAction(id: string): Promise<ApiResult<Post>> {
  return requestJson<Post>(`/api/posts/${id}`);
}

export async function createPostAction(
  input: CreatePostInput,
): Promise<ApiResult<Post>> {
  return requestJson<Post>("/api/posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updatePostAction(
  id: string,
  patch: UpdatePostInput,
): Promise<ApiResult<Post>> {
  return requestJson<Post>(`/api/posts/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deletePostAction(id: string): Promise<ApiResult<null>> {
  return requestJson<null>(`/api/posts/${id}`, { method: "DELETE" });
}
