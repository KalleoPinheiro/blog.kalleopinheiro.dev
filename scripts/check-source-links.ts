/**
 * Checks the `sources` URLs of published posts. A refused or rate-limited
 * host (403, 429) is not a broken link. This script is allowed to fail in CI
 * without blocking the build: external sites flap.
 */
import { loadPostsFrom, postsDirectory } from "../src/lib/content/load";
import {
  checkSourceUrl,
  publishedSourceUrls,
} from "../src/lib/content/source-links";

async function main(): Promise<void> {
  const urls = publishedSourceUrls(loadPostsFrom(postsDirectory()));
  const results = await Promise.all(urls.map((url) => checkSourceUrl(url)));
  const failed = results.filter((result) => !result.ok);
  for (const result of results) {
    console.log(`${result.ok ? "ok" : "fail"} ${result.detail} ${result.url}`);
  }
  if (failed.length > 0) {
    console.error(`${failed.length} source URL(s) failed`);
    process.exit(1);
  }
  console.log(`sources ok: ${results.length} url(s)`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
