import { query } from "@anthropic-ai/claude-agent-sdk";
import type { AgentQuery } from "./lib/agent-sdk-client";
import { createAgentDraftGenerator } from "./lib/agent-sdk-draft-generator";
import { fetchArticleContent } from "./lib/article-content";
import { createTokenBudget } from "./lib/budget";
import { loadRoutinesConfig } from "./lib/config";
import type { GenerateDraft } from "./lib/enrich-prompt";
import { createRoutineLogging } from "./lib/logger";
import { reportRunHealth } from "./lib/report-run-health";
import { createRoutinesClient } from "./lib/routines-client";
import {
  DEFAULT_ENRICH_LIMIT,
  DEFAULT_ENRICH_TOKEN_BUDGET,
  type FetchArticle,
  runEnrich,
} from "./lib/run-enrich";

/**
 * Enrich-and-Write routine entrypoint (spec §5, Phase 5):
 * `pnpm tsx routines/enrich.ts`.
 *
 * Reads the approved proposals over the Bearer API, asks Claude to write a full
 * Markdown draft per proposal (structured output), and POSTs each to
 * `/api/routines/drafts`. All orchestration and prompt logic lives in the
 * unit-tested `lib/` modules; this file is only the runtime wiring (real env,
 * the Agent SDK call, exit code), and is therefore excluded from coverage.
 */
const DEFAULT_MODEL = "claude-opus-4-8";

function buildGenerator(): GenerateDraft {
  const model = process.env.ROUTINE_ENRICH_MODEL?.trim() || DEFAULT_MODEL;
  // The SDK `Query` is a richer object than the structural AgentQuery the
  // generator depends on (its messages are read as AgentResultMessage); the
  // narrowing cast keeps the backend unit-testable without the SDK package.
  return createAgentDraftGenerator({
    query: query as unknown as AgentQuery,
    model,
  });
}

/**
 * Reads a non-negative integer env var, falling back to `fallback` when
 * unset/blank/invalid. `0` is allowed (e.g. a token budget of 0 disables the
 * ceiling); a blank value — as an unset GitHub Actions `vars.*` expands to —
 * must still fall back, so it is rejected before the numeric parse.
 */
function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

/** Bound on one article download so a stalled host never blocks the run. */
const FETCH_TIMEOUT_MS = 15_000;

/**
 * Downloads a source article's HTML (spec 008 §5). Runtime wiring only (real
 * `fetch`, real timeout) — the extraction logic lives in the unit-tested
 * `lib/article-content.ts`, which maps any throw here to a `null` article.
 */
async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { accept: "text/html,application/xhtml+xml" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    redirect: "follow",
  });
  if (!response.ok) {
    throw new Error(`Fetch of ${url} failed with status ${response.status}`);
  }
  return response.text();
}

const fetchArticle: FetchArticle = (url) => fetchArticleContent(url, fetchHtml);

const { logger, log } = createRoutineLogging("enrich");

async function main(): Promise<void> {
  // The Agent SDK authenticates from the ambient environment: a Pro/Max
  // subscription token or an API key satisfies it.
  if (
    !process.env.CLAUDE_CODE_OAUTH_TOKEN?.trim() &&
    !process.env.ANTHROPIC_API_KEY?.trim()
  ) {
    throw new Error(
      "Missing required env var: CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY",
    );
  }

  const config = loadRoutinesConfig();
  const client = createRoutinesClient(config);
  try {
    const summary = await runEnrich({
      client,
      generate: buildGenerator(),
      fetchArticle,
      limit: envInt("ROUTINE_ENRICH_LIMIT", DEFAULT_ENRICH_LIMIT),
      budget: createTokenBudget(
        envInt("ROUTINE_ENRICH_TOKEN_BUDGET", DEFAULT_ENRICH_TOKEN_BUDGET),
      ),
      logger,
    });
    log.info({ summary }, "enrich run complete");
    // Surface non-conflict failures to the scheduler. 409 conflicts are counted
    // separately (summary.conflicts) and are an expected no-op, so they stay 0.
    const failed = summary.failed > 0;
    await reportRunHealth(client, "enrich", failed, log);
    if (failed) {
      process.exitCode = 1;
    }
  } catch (error) {
    // A hard failure still counts toward the consecutive-failure alert.
    await reportRunHealth(client, "enrich", true, log);
    throw error;
  }
}

main().catch((error) => {
  log.error({ err: error }, "enrich run failed");
  process.exitCode = 1;
});
