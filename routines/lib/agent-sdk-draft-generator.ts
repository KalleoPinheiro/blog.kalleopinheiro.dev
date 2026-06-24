import { z } from "zod";
import { type AgentQuery, runStructuredQuery } from "./agent-sdk-client";
import {
  buildDraftPrompt,
  draftWriteSchema,
  type GenerateDraft,
  parseDraftWrite,
} from "./enrich-prompt";

/**
 * Claude Agent SDK backend for the enrich routine — the alternative to the raw
 * Messages API generator in `routines/enrich.ts`. Shares the SDK plumbing in
 * {@link runStructuredQuery} (see `agent-sdk-client.ts`) and only adds the draft
 * schema and prompt, so it stays unit-testable without the SDK package.
 */

/** Injected collaborators for {@link createAgentDraftGenerator}. */
export interface AgentDraftGeneratorDeps {
  readonly query: AgentQuery;
  readonly model: string;
}

/**
 * Builds a {@link GenerateDraft} backed by the Agent SDK. Requests the full post
 * as JSON-schema structured output derived from {@link draftWriteSchema}, then
 * re-validates it locally so a malformed write fails here, not at the endpoint —
 * matching the Messages-API generator exactly. A full post is a long output; if
 * the SDK exhausts its structured-output retries it surfaces a non-success
 * result, which {@link runStructuredQuery} turns into a thrown error.
 */
export function createAgentDraftGenerator(
  deps: AgentDraftGeneratorDeps,
): GenerateDraft {
  const schema = z.toJSONSchema(draftWriteSchema) as Record<string, unknown>;

  return async (proposal) => {
    const { output, usage } = await runStructuredQuery(deps.query, {
      model: deps.model,
      prompt: buildDraftPrompt(proposal),
      schema,
    });
    return { value: parseDraftWrite(output), usage };
  };
}
