import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createTokenBudget } from "./lib/budget";
import { loadRoutinesConfig } from "./lib/config";
import {
  buildDraftPrompt,
  draftWriteSchema,
  type GenerateDraft,
  parseDraftWrite,
} from "./lib/enrich-prompt";
import { createRoutineLogging } from "./lib/logger";
import { reportRunHealth } from "./lib/report-run-health";
import { createRoutinesClient } from "./lib/routines-client";
import {
  DEFAULT_ENRICH_LIMIT,
  DEFAULT_ENRICH_TOKEN_BUDGET,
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
 * the Anthropic SDK call, exit code), and is therefore excluded from coverage.
 */
const DEFAULT_MODEL = "claude-opus-4-8";

function buildGenerator(): GenerateDraft {
  const client = new Anthropic();
  const model = process.env.ROUTINE_ENRICH_MODEL?.trim() || DEFAULT_MODEL;

  return async (proposal) => {
    const { system, user } = buildDraftPrompt(proposal);
    const message = await client.messages.parse({
      model,
      // A full post is a long output; 16K stays under the SDK HTTP timeout.
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      system,
      messages: [{ role: "user", content: user }],
      output_config: { format: zodOutputFormat(draftWriteSchema) },
    });
    return {
      // Re-validate locally so a malformed write fails here, not at the endpoint.
      value: parseDraftWrite(message.parsed_output),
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

const { logger, log } = createRoutineLogging("enrich");

async function main(): Promise<void> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new Error("Missing required env var: ANTHROPIC_API_KEY");
  }

  const config = loadRoutinesConfig();
  const client = createRoutinesClient(config);
  try {
    const summary = await runEnrich({
      client,
      generate: buildGenerator(),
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
