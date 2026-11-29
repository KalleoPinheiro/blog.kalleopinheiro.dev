/**
 * Compiles each post body with the MDX compiler. Run under plain Node (not
 * tsx): tsx's CJS loader cannot import `estree-walker`, which only ships an
 * ESM export.
 *
 * stdin: JSON [{ "file": string, "body": string }]
 */

import { readFileSync } from "node:fs";
import { compile } from "@mdx-js/mdx";

const posts = JSON.parse(readFileSync(0, "utf8"));
const errors = [];

for (const post of posts) {
  try {
    await compile(post.body, { development: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`${post.file}: MDX failed to compile\n${message}`);
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n\n"));
  process.exit(1);
}
