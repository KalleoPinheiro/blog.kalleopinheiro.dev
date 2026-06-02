import {
  createPostAction,
  deletePostAction,
  getPostAction,
  listPostsAction,
  updatePostAction,
} from "../actions/post.actions";
import type {
  ApiResult,
  CreatePostInput,
  ListPostsQuery,
  Post,
  UpdatePostInput,
} from "../domain/post.types";

/**
 * Unwraps an ApiResult for UI consumption: returns the data on success, throws
 * a descriptive Error on failure so components can rely on try/catch.
 */
function unwrap<TData>(result: ApiResult<TData>): TData {
  if (!result.success) {
    throw new Error(result.error.message);
  }
  return result.data;
}

/**
 * Client-facing facade over the Posts Server Actions. Components call this; it
 * delegates to actions and normalises errors.
 */
export const postClientService = {
  async list(query: ListPostsQuery = {}): Promise<Post[]> {
    return unwrap(await listPostsAction(query));
  },
  async getById(id: string): Promise<Post> {
    return unwrap(await getPostAction(id));
  },
  async create(input: CreatePostInput): Promise<Post> {
    return unwrap(await createPostAction(input));
  },
  async update(id: string, patch: UpdatePostInput): Promise<Post> {
    return unwrap(await updatePostAction(id, patch));
  },
  async remove(id: string): Promise<void> {
    unwrap(await deletePostAction(id));
  },
} as const;
