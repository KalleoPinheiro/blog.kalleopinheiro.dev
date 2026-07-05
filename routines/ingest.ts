import { loadRoutinesConfig } from "./lib/config";
import { devtoSource } from "./lib/devto-source";
import { parseRssFeeds } from "./lib/feeds";
import { hackerNewsSource } from "./lib/hn-source";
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

/** Splits a comma-separated env list into trimmed, de-duplicated values. */
function parseCsv(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  const values = raw
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  // Dedupe so `ai,ai` doesn't build two identical sources (redundant calls).
  return [...new Set(values)];
}

/** Parses a positive-integer env value, or `undefined` when unset/invalid. */
function parsePositiveInt(raw: string | undefined): number | undefined {
  if (!raw) {
    return undefined;
  }
  const value = Number(raw.trim());
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

/** Builds the Hacker News sources: an optional front page + one per query. */
function hackerNewsSources(): ItemSource[] {
  const sources: ItemSource[] = [];
  if (process.env.ROUTINE_HN_FRONT_PAGE?.trim() === "true") {
    sources.push(hackerNewsSource({}, fetchJson));
  }
  for (const query of parseCsv(process.env.ROUTINE_HN_QUERIES)) {
    sources.push(hackerNewsSource({ query }, fetchJson));
  }
  return sources;
}

/** Builds the dev.to sources: one per tag, sharing the engagement filters. */
function devtoSources(): ItemSource[] {
  const tags = parseCsv(process.env.ROUTINE_DEVTO_TAGS);
  const shared = {
    perPage: parsePositiveInt(process.env.ROUTINE_DEVTO_PER_PAGE),
    top: parsePositiveInt(process.env.ROUTINE_DEVTO_TOP),
    minReactions: parsePositiveInt(process.env.ROUTINE_DEVTO_MIN_REACTIONS),
    minReadingMinutes: parsePositiveInt(
      process.env.ROUTINE_DEVTO_MIN_READING_MINUTES,
    ),
    tagsExclude: parseCsv(process.env.ROUTINE_DEVTO_TAGS_EXCLUDE),
  };
  return tags.map((tag) => devtoSource({ tag, ...shared }, fetchJson));
}

function buildSources(): ItemSource[] {
  const feeds = parseRssFeeds(process.env.ROUTINE_RSS_FEEDS);
  return [
    ...rssSources(feeds, fetchText),
    ...devtoSources(),
    ...hackerNewsSources(),
  ];
}

const { logger, log } = createRoutineLogging("ingest");

async function main(): Promise<void> {
  const config = loadRoutinesConfig();
  const sources = buildSources();
  if (sources.length === 0) {
    log.warn(
      "no sources configured (set ROUTINE_RSS_FEEDS, ROUTINE_DEVTO_TAGS, " +
        "ROUTINE_HN_FRONT_PAGE, and/or ROUTINE_HN_QUERIES)",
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
