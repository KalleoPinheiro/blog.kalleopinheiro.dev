import type { NextRequest } from "next/server";
import { getCachedHomePosts } from "@/modules/posts/services/home-posts-cache";
import { buildRssFeed } from "@/modules/posts/services/rss";

// Rendered at request time (the build has no database); the post listing is
// the same cached homepage query, so only a cache miss hits Postgres.
export const dynamic = "force-dynamic";

/** Public origin for feed links: SITE_URL when set, else the request origin. */
function feedOrigin(request: NextRequest): string {
  const raw = process.env.SITE_URL?.trim();
  return raw ? raw : request.nextUrl.origin;
}

export async function GET(request: NextRequest): Promise<Response> {
  const posts = await getCachedHomePosts();
  const xml = buildRssFeed(posts, feedOrigin(request));

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
    },
  });
}
