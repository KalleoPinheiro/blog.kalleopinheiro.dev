import { loadRoutinesConfig } from "./lib/config";
import { devtoSource } from "./lib/devto-source";
import { parseRssFeeds } from "./lib/feeds";
import { createRoutineLogging } from "./lib/logger";
import { reportRunHealth } from "./lib/report-run-health";
import { createRoutinesClient } from "./lib/routines-client";
import { rssSources } from "./lib/rss-source";
import { runIngest } from "./lib/run-ingest";
import type { ItemSource } from "./lib/source";

/**
 * Ingest routine entrypoint (spec §5, Phase 5; multi-source in Phase D):
 * `pnpm tsx routines/ingest.ts`.
 *
 * Discovers items from every configured source — RSS feeds (`ROUTINE_RSS_FEEDS`)
 * and dev.to tags (`ROUTINE_DEVTO_TAGS`) — and POSTs each to the Bearer-guarded
 * `/api/routines/raw-items` endpoint. All logic lives in the unit-tested `lib/`
 * modules; this file is only the runtime wiring (real env, real `fetch`, exit
 * code), and is therefore excluded from coverage.
 */
const DEFAULT_TIMEOUT_MS = 10_000;

async function fetchWithTimeout(
  url: string,
  accept: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { accept },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Fetch failed (${response.status}): ${url}`);
    }
    return response;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Fetch timeout (${timeoutMs}ms): ${url}`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url: string): Promise<string> {
  const response = await fetchWithTimeout(
    url,
    "application/rss+xml, application/xml, text/xml",
  );
  return response.text();
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetchWithTimeout(url, "application/json");
  return response.json();
}

/** Parses the comma-separated `ROUTINE_DEVTO_TAGS` env into trimmed tags. */
function parseDevtoTags(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  const tags = raw
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
  // Dedupe so `ai,ai` doesn't build two identical sources (redundant calls).
  return [...new Set(tags)];
}

function buildSources(): ItemSource[] {
  const feeds = parseRssFeeds(process.env.ROUTINE_RSS_FEEDS);
  const devtoTags = parseDevtoTags(process.env.ROUTINE_DEVTO_TAGS);
  return [
    ...rssSources(feeds, fetchText),
    ...devtoTags.map((tag) => devtoSource({ tag }, fetchJson)),
  ];
}

const { logger, log } = createRoutineLogging("ingest");

async function main(): Promise<void> {
  const config = loadRoutinesConfig();
  const sources = buildSources();
  if (sources.length === 0) {
    log.warn(
      "no sources configured (set ROUTINE_RSS_FEEDS and/or ROUTINE_DEVTO_TAGS)",
    );
    return;
  }

  const client = createRoutinesClient(config);
  try {
    const summary = await runIngest({ client, sources, logger });
    log.info({ summary }, "ingest run complete");
    // Surface failures (failed sources or item submissions) to the scheduler.
    const failed = summary.failed > 0;
    await reportRunHealth(client, "ingest", failed, log);
    if (failed) {
      process.exitCode = 1;
    }
  } catch (error) {
    // A hard failure still counts toward the consecutive-failure alert.
    await reportRunHealth(client, "ingest", true, log);
    throw error;
  }
}

main().catch((error) => {
  log.error({ err: error }, "ingest run failed");
  process.exitCode = 1;
});
