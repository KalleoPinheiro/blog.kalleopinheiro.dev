import { unstable_cache } from "next/cache";
import { listPosts } from "../api/post.controller";
import { getPostRepository } from "../data/post.repository";
import type { Post } from "../domain/post.types";

/**
 * Cache tag for the homepage's post listing (P1, Fase 10). Every mutation
 * that can change what the homepage shows (`admin.actions.ts`,
 * `curation.actions.ts` on publish/retry) must call
 * `revalidateTag(HOME_POSTS_CACHE_TAG, "max")`. `"max"` is stale-while-
 * revalidate, not immediate purge: the next request can still see the
 * pre-write list while a fresh one is fetched in the background.
 */
export const HOME_POSTS_CACHE_TAG = "posts:home";

/**
 * Caches the homepage's full post listing across requests so the Postgres
 * query — previously run on every hit — only runs on a cache miss or after
 * `revalidateTag`/`revalidatePath("/")` (P1). The route itself stays
 * `force-dynamic`: "/" is a param-less top-level route, so unlike
 * `/posts/[slug]` (which defers to first-request via an empty
 * `generateStaticParams`) it has no way to skip build-time prerendering when
 * `DATABASE_URL` is absent from the build environment.
 */
export const getCachedHomePosts = unstable_cache(
  async (): Promise<Post[]> => listPosts(getPostRepository(), {}),
  ["home-posts"],
  { tags: [HOME_POSTS_CACHE_TAG], revalidate: 3600 },
);
