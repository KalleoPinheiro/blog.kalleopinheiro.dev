import { query } from "@anthropic-ai/claude-agent-sdk";
import type { AgentQuery } from "./lib/agent-sdk-client";
import { createAgentProposalGenerator } from "./lib/agent-sdk-generator";
import type { RawItem } from "./lib/routines-client";

/**
 * Spike smoke test for the Agent SDK ideate backend: `pnpm routine:ideate:smoke`
 * (loads `.env.local` via Node's `--env-file`).
 *
 * Runs the SDK-backed proposal generator against a single hardcoded RawItem and
 * prints the structured JSON plus token usage — letting you eyeball the output
 * quality with a Pro/Max `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`)
 * or an `ANTHROPIC_API_KEY`, without standing up the routines API or a DB. Not
 * wired into the pipeline; delete once the backend decision is made.
 */
const SAMPLE_ITEM: RawItem = {
  id: "11111111-1111-4111-8111-111111111111",
  sourceType: "rss",
  sourceUrl: "https://example.com/edge-ai",
  title: "Rodando modelos de IA na borda (edge)",
  summary:
    "Panorama de como mover inferência de LLMs para a edge: latência, custo e privacidade.",
  publishedAt: "2026-06-01T00:00:00.000Z",
  tags: ["ia", "edge", "infraestrutura"],
  status: "queued",
  createdAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
};

async function main(): Promise<void> {
  if (
    !process.env.CLAUDE_CODE_OAUTH_TOKEN?.trim() &&
    !process.env.ANTHROPIC_API_KEY?.trim()
  ) {
    throw new Error(
      "Set CLAUDE_CODE_OAUTH_TOKEN (run `claude setup-token`) or ANTHROPIC_API_KEY first",
    );
  }

  const model = process.env.ROUTINE_IDEATE_MODEL?.trim() || "claude-opus-4-8";
  const generate = createAgentProposalGenerator({
    query: query as unknown as AgentQuery,
    model,
  });

  const start = Date.now();
  const { value, usage } = await generate(SAMPLE_ITEM);
  const elapsedMs = Date.now() - start;

  // Spike output: stdout is the deliverable here, so console is intentional.
  console.log(JSON.stringify({ proposal: value, usage, elapsedMs }, null, 2));
}

main().catch((error) => {
  console.error("smoke run failed:", error);
  process.exitCode = 1;
});
