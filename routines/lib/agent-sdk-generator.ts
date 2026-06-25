import { z } from "zod";
import { type AgentQuery, runStructuredQuery } from "./agent-sdk-client";
import {
  buildProposalPrompt,
  type GenerateProposal,
  parseProposalDraft,
  proposalDraftSchema,
} from "./ideate-prompt";

/**
 * Claude Agent SDK backend for the ideate routine — the alternative to the raw
 * Messages API generator in `routines/ideate.ts`. Shares the SDK plumbing in
 * {@link runStructuredQuery} (see `agent-sdk-client.ts`) and only adds the
 * proposal schema and prompt, so it stays unit-testable without the SDK package.
 */

/** Injected collaborators for {@link createAgentProposalGenerator}. */
export interface AgentProposalGeneratorDeps {
  readonly query: AgentQuery;
  readonly model: string;
}

/**
 * Builds a {@link GenerateProposal} backed by the Agent SDK. Requests the
 * proposal as JSON-schema structured output derived from
 * {@link proposalDraftSchema}, then re-validates it locally so a malformed draft
 * fails here, not at the endpoint — matching the Messages-API generator exactly.
 */
export function createAgentProposalGenerator(
  deps: AgentProposalGeneratorDeps,
): GenerateProposal {
  const schema = z.toJSONSchema(proposalDraftSchema) as Record<string, unknown>;

  return async (item) => {
    const { output, usage } = await runStructuredQuery(deps.query, {
      model: deps.model,
      prompt: buildProposalPrompt(item),
      schema,
    });
    return { value: parseProposalDraft(output), usage };
  };
}
