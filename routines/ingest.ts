import { loadRoutinesConfig } from "./lib/config";
import { parseRssFeeds } from "./lib/feeds";
import { createRoutinesClient } from "./lib/routines-client";
import { runIngest } from "./lib/run-ingest";

/**
 * Ingest routine entrypoint (spec §5, Phase 5): `pnpm tsx routines/ingest.ts`.
 *
 * Discovers RSS entries from the feeds in `ROUTINE_RSS_FEEDS` and POSTs each to
 * the Bearer-guarded `/api/routines/raw-items` endpoint. All logic lives in the
 * unit-tested `lib/` modules; this file is only the runtime wiring (real env,
 * real `fetch`, exit code), and is therefore excluded from coverage.
 */
async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { accept: "application/rss+xml, application/xml, text/xml" },
  });
  if (!response.ok) {
    throw new Error(`Feed fetch failed (${response.status}): ${url}`);
  }
  return response.text();
}

async function main(): Promise<void> {
  const config = loadRoutinesConfig();
  const feeds = parseRssFeeds(process.env.ROUTINE_RSS_FEEDS);
  if (feeds.length === 0) {
    console.warn("[ingest] no feeds configured (set ROUTINE_RSS_FEEDS)");
    return;
  }

  const client = createRoutinesClient(config);
  const summary = await runIngest({
    client,
    feeds,
    fetchText,
    logger: console,
  });
  console.log("[ingest] done", JSON.stringify(summary));
}

main().catch((error) => {
  console.error("[ingest] fatal", error);
  process.exitCode = 1;
});
