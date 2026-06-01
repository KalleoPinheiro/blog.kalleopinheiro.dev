import type { z } from "zod";
import type {
  categoryKeySchema,
  createPostSchema,
  healthcheckSchema,
  idParamSchema,
  listPostsQuerySchema,
  postContentSchema,
  postSchema,
  updatePostSchema,
} from "./post.schema";

export type CategoryKey = z.infer<typeof categoryKeySchema>;
export type PostContent = z.infer<typeof postContentSchema>;
export type Post = z.infer<typeof postSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type IdParam = z.infer<typeof idParamSchema>;
export type ListPostsQuery = z.infer<typeof listPostsQuerySchema>;
export type Healthcheck = z.infer<typeof healthcheckSchema>;

/** Discriminated result envelope returned across the module's layers. */
export type ApiResult<TData> =
  | { readonly success: true; readonly data: TData }
  | { readonly success: false; readonly error: ApiError };

export interface ApiError {
  readonly message: string;
  readonly issues?: ReadonlyArray<{
    readonly path: string;
    readonly message: string;
  }>;
}
