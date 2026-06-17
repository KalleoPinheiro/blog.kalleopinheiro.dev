import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createTokenBudget } from "./lib/budget";
import { loadRoutinesConfig } from "./lib/config";
import {
  buildProposalPrompt,
  type GenerateProposal,
  parseProposalDraft,
  proposalDraftSchema,
} from "./lib/ideate-prompt";
import { createRoutineLogging } from "./lib/logger";
import { reportRunHealth } from "./lib/report-run-health";
import { createRoutinesClient } from "./lib/routines-client";
import {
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
 * the Anthropic SDK call, exit code), and is therefore excluded from coverage.
 */
const DEFAULT_MODEL = "claude-opus-4-8";

function buildGenerator(): GenerateProposal {
  const client = new Anthropic();
  const model = process.env.ROUTINE_IDEATE_MODEL?.trim() || DEFAULT_MODEL;

  return async (item) => {
    const { system, user } = buildProposalPrompt(item);
    const message = await client.messages.parse({
      model,
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      system,
      messages: [{ role: "user", content: user }],
      output_config: { format: zodOutputFormat(proposalDraftSchema) },
    });
    return {
      // Re-validate locally so a malformed draft fails here, not at the endpoint.
      value: parseProposalDraft(message.parsed_output),
      usage: {
        inputTokens: message.usage?.input_tokens ?? 0,
        outputTokens: message.usage?.output_tokens ?? 0,
      },
    };
  };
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
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new Error("Missing required env var: ANTHROPIC_API_KEY");
  }

  const config = loadRoutinesConfig();
  const client = createRoutinesClient(config);
  try {
    const summary = await runIdeate({
      client,
      generate: buildGenerator(),
      limit: envInt("ROUTINE_IDEATE_LIMIT", DEFAULT_IDEATE_LIMIT),
      budget: createTokenBudget(
        envInt("ROUTINE_IDEATE_TOKEN_BUDGET", DEFAULT_IDEATE_TOKEN_BUDGET),
      ),
      logger,
    });
    log.info({ summary }, "ideate run complete");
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
