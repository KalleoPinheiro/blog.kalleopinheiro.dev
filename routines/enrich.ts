import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { loadRoutinesConfig } from "./lib/config";
import {
  buildDraftPrompt,
  draftWriteSchema,
  type GenerateDraft,
  parseDraftWrite,
} from "./lib/enrich-prompt";
import { createRoutinesClient } from "./lib/routines-client";
import { runEnrich } from "./lib/run-enrich";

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
    // Re-validate locally so a malformed write fails here, not at the endpoint.
    return parseDraftWrite(message.parsed_output);
  };
}

async function main(): Promise<void> {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw new Error("Missing required env var: ANTHROPIC_API_KEY");
  }

  const config = loadRoutinesConfig();
  const client = createRoutinesClient(config);
  const summary = await runEnrich({
    client,
    generate: buildGenerator(),
    logger: console,
  });
  console.log("[enrich] done", JSON.stringify(summary));
  // Surface non-conflict failures to the scheduler. 409 conflicts are counted
  // separately (summary.conflicts) and are an expected no-op, so they stay 0.
  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("[enrich] fatal", error);
  process.exitCode = 1;
});
