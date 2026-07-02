import type { PostRepository } from "../data/post.repository";
import type {
  CreatePostInput,
  ListPostsQuery,
  Post,
  UpdatePostInput,
} from "../domain/post.types";

/** Returns posts filtered by the supplied query and paginated (P3, Fase 9: pushed down to the repository). */
export async function listPosts(
  repository: PostRepository,
  query: ListPostsQuery,
): Promise<Post[]> {
  return repository.findMany(query);
}

/** Returns up to `limit` posts related to `slug` (P2, Fase 9: bounded at the repository, not a full `findAll()`). */
export async function getRelatedPosts(
  repository: PostRepository,
  slug: string,
  limit: number,
): Promise<Post[]> {
  return repository.findRelated(slug, limit);
}

export async function getPost(
  repository: PostRepository,
  id: string,
): Promise<Post | undefined> {
  return repository.findById(id);
}

export async function getPostBySlug(
  repository: PostRepository,
  slug: string,
): Promise<Post | undefined> {
  return repository.findBySlug(slug);
}

export async function createPost(
  repository: PostRepository,
  input: CreatePostInput,
): Promise<Post> {
  return repository.create(input);
}

export async function updatePost(
  repository: PostRepository,
  id: string,
  patch: UpdatePostInput,
): Promise<Post | undefined> {
  return repository.update(id, patch);
}

export async function removePost(
  repository: PostRepository,
  id: string,
): Promise<boolean> {
  return repository.remove(id);
}
