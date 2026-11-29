import { readFileSync } from "node:fs";
import path from "node:path";
import { getVisiblePosts } from "@/lib/content/load";
import { buildRssFeed } from "@/lib/content/rss";
import { site } from "@/lib/site";

export const dynamic = "force-static";

interface RenderedPost {
  slug: string;
  html: string;
}

/**
 * HTML is produced by `scripts/write-rss-html.ts` before `next build`.
 * The App Router cannot import `react-dom/server`.
 */
function htmlBySlug(): Map<string, string> {
  const file = path.join(
    process.cwd(),
    "src",
    "lib",
    "content",
    "generated-rss.json",
  );
  const rendered = JSON.parse(readFileSync(file, "utf8")) as RenderedPost[];
  return new Map(rendered.map((item) => [item.slug, item.html]));
}

export function GET(): Response {
  const html = htmlBySlug();
  const entries = getVisiblePosts().map((post) => {
    const body = html.get(post.slug);
    if (!body) {
      throw new Error(
        `Missing RSS HTML for ${post.slug}. Run pnpm build (it writes generated-rss.json).`,
      );
    }
    return {
      title: post.title,
      slug: post.slug,
      date: post.date,
      html: body,
    };
  });

  return new Response(buildRssFeed(entries, site.url), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
