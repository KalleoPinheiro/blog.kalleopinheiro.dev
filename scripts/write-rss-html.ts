import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import {
  loadPostsFrom,
  postsDirectory,
  selectVisiblePosts,
} from "../src/lib/content/load";

/**
 * Writes the HTML the RSS route serves. Runs before `next build`, outside the
 * Next bundle, because the App Router refuses to import `react-dom/server`.
 *
 * Visibility matches production: drafts are included only on Vercel preview
 * (`VERCEL_ENV=preview`), same rule as the pages.
 */
const posts = selectVisiblePosts(loadPostsFrom(postsDirectory()), {
  NODE_ENV: "production",
  VERCEL_ENV: process.env.VERCEL_ENV,
});

const rendered = spawnSync(
  process.execPath,
  [path.join(process.cwd(), "scripts", "render-rss-html.mjs")],
  {
    input: JSON.stringify(
      posts.map((post) => ({ slug: post.slug, body: post.body })),
    ),
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  },
);

if (rendered.status !== 0) {
  console.error(rendered.stderr || rendered.stdout);
  process.exit(rendered.status ?? 1);
}

const out = path.join(
  process.cwd(),
  "src",
  "lib",
  "content",
  "generated-rss.json",
);
writeFileSync(out, rendered.stdout);
console.log(`rss html: ${posts.length} post(s)`);
