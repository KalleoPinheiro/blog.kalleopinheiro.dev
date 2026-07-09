import { query } from "@anthropic-ai/claude-agent-sdk";
import type { AgentQuery } from "./lib/agent-sdk-client";
import { createAgentProposalGenerator } from "./lib/agent-sdk-generator";
import { createTokenBudget } from "./lib/budget";
import { loadRoutinesConfig } from "./lib/config";
import type { GenerateProposal } from "./lib/ideate-prompt";
import { createRoutineLogging } from "./lib/logger";
import { reportRunHealth } from "./lib/report-run-health";
import { createRoutinesClient } from "./lib/routines-client";
import {
  DEFAULT_DAILY_PROPOSAL_CAP,
  DEFAULT_IDEATE_LIMIT,
  DEFAULT_IDEATE_TOKEN_BUDGET,
  runIdeate,
} from "./lib/run-ideate";

/**
 * Ideate routine entrypoint (spec §5, Phase 5): `pnpm tsx routines/ideate.ts`.
 *
 * Reads the queued raw items over the Bearer API, asks Claude for one blog-post
 * proposal per item (structured output), and POSTs each to
 * `/api/routines/proposals`. All orchestration and prompt logic lives in the
 * unit-tested `lib/` modules; this file is only the runtime wiring (real env,
 * the Agent SDK call, exit code), and is therefore excluded from coverage.
 */
const DEFAULT_MODEL = "claude-opus-4-8";

function buildGenerator(): GenerateProposal {
  const model = process.env.ROUTINE_IDEATE_MODEL?.trim() || DEFAULT_MODEL;
  // The SDK `Query` is a richer object than the structural AgentQuery the
  // generator depends on (its messages are read as AgentResultMessage); the
  // narrowing cast keeps the backend unit-testable without the SDK package.
  return createAgentProposalGenerator({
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

const { logger, log } = createRoutineLogging("ideate");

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
    const summary = await runIdeate({
      client,
      generate: buildGenerator(),
      limit: envInt("ROUTINE_IDEATE_LIMIT", DEFAULT_IDEATE_LIMIT),
      dailyCap: envInt(
        "ROUTINE_DAILY_PROPOSAL_CAP",
        DEFAULT_DAILY_PROPOSAL_CAP,
      ),
      budget: createTokenBudget(
        envInt("ROUTINE_IDEATE_TOKEN_BUDGET", DEFAULT_IDEATE_TOKEN_BUDGET),
      ),
      logger,
    });
    log.info({ summary }, "ideate run complete");

    // Spec 008 §3: announce the day's created proposals in one Telegram
    // digest (sent server-side by the app). Best-effort — a digest failure
    // logs a warning and never fails the run (G6).
    if (summary.createdProposals.length > 0) {
      try {
        await client.submitDigest({ items: [...summary.createdProposals] });
        log.info(
          { items: summary.createdProposals.length },
          "daily digest submitted",
        );
      } catch (error) {
        log.warn(
          { err: error },
          "daily digest submission failed (best-effort)",
        );
      }
    }
    // Surface non-conflict failures to the scheduler. 409 conflicts are counted
    // separately (summary.conflicts) and are an expected no-op, so they stay 0.
    const failed = summary.failed > 0;
    await reportRunHealth(client, "ideate", failed, log);
    if (failed) {
      process.exitCode = 1;
    }
  } catch (error) {
    // A hard failure still counts toward the consecutive-failure alert.
    await reportRunHealth(client, "ideate", true, log);
    throw error;
  }
}

main().catch((error) => {
  log.error({ err: error }, "ideate run failed");
  process.exitCode = 1;
});
