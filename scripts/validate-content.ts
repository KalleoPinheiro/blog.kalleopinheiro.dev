import { spawnSync } from "node:child_process";
import path from "node:path";
import { loadPostsFrom, postsDirectory } from "../src/lib/content/load";
import {
  socialDirectory,
  validateSocialCompanions,
} from "../src/lib/content/social";
import { loadSourcesFile } from "../src/lib/content/sources";

/**
 * Fails the build when a post, the source list, or a social companion is
 * invalid. Drafts are checked too — production simply doesn't render them.
 */
function main(): void {
  const posts = loadPostsFrom(postsDirectory());
  const errors: string[] = [];

  const compiled = spawnSync(
    process.execPath,
    [path.join(process.cwd(), "scripts", "compile-mdx.mjs")],
    {
      input: JSON.stringify(
        posts.map((post) => ({ file: post.file, body: post.body })),
      ),
      encoding: "utf8",
    },
  );
  if (compiled.status !== 0) {
    errors.push(
      compiled.stderr.trim() || compiled.stdout.trim() || "MDX compile failed",
    );
  }

  try {
    loadSourcesFile(path.join(process.cwd(), "content", "sources.yml"));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  errors.push(
    ...validateSocialCompanions(
      socialDirectory(),
      new Set(posts.map((post) => post.slug)),
      new Set(
        posts
          .filter((post) => post.status === "published")
          .map((post) => post.slug),
      ),
    ),
  );

  if (errors.length > 0) {
    console.error(errors.join("\n\n"));
    process.exit(1);
  }

  const published = posts.filter((post) => post.status === "published").length;
  console.log(`content ok: ${posts.length} post(s), ${published} published`);
}

main();
