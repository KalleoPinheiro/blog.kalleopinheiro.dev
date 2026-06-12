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
const DEFAULT_TIMEOUT_MS = 10_000;

async function fetchText(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { accept: "application/rss+xml, application/xml, text/xml" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Feed fetch failed (${response.status}): ${url}`);
    }
    return await response.text();
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Feed fetch timeout (${timeoutMs}ms): ${url}`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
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
  // Surface failures (failed feeds or item submissions) to the scheduler.
  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("[ingest] fatal", error);
  process.exitCode = 1;
});
