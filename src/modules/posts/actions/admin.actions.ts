"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { readSession } from "@/modules/auth/services/session";
import { createPost, removePost, updatePost } from "../api/post.controller";
import { getPostRepository } from "../data/post.repository";
import { createPostSchema, updatePostSchema } from "../domain/post.schema";
import { HOME_POSTS_CACHE_TAG } from "../services/home-posts-cache";

export type AdminActionResult =
  | { success: true }
  | { success: false; error: string };

async function isAdmin(): Promise<boolean> {
  const session = await readSession();
  return session?.role === "admin";
}

function revalidatePosts(): void {
  revalidateTag(HOME_POSTS_CACHE_TAG, "max");
  revalidatePath("/");
  revalidatePath("/admin");
}

export async function adminCreatePost(
  input: unknown,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return { success: false, error: "Não autorizado" };
  }
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Dados inválidos" };
  }
  await createPost(getPostRepository(), parsed.data);
  revalidatePosts();
  return { success: true };
}

export async function adminUpdatePost(
  id: string,
  input: unknown,
): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return { success: false, error: "Não autorizado" };
  }
  const parsed = updatePostSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "Dados inválidos" };
  }
  const updated = await updatePost(getPostRepository(), id, parsed.data);
  if (!updated) {
    return { success: false, error: "Post não encontrado" };
  }
  revalidatePosts();
  return { success: true };
}

export async function adminDeletePost(id: string): Promise<AdminActionResult> {
  if (!(await isAdmin())) {
    return { success: false, error: "Não autorizado" };
  }
  const removed = await removePost(getPostRepository(), id);
  if (!removed) {
    return { success: false, error: "Post não encontrado" };
  }
  revalidatePosts();
  return { success: true };
}
