import { resubmitProposal } from "@/modules/curation/api/curation.controller";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import {
  type RouteContext,
  runRoutineTransition,
} from "@/modules/routines/api/routine-transition";

export const dynamic = "force-dynamic";

/**
 * Re-submit a Proposal after a revision request (spec §5.2):
 * `revision_requested → pending`. 409 if the proposal is not in
 * `revision_requested`.
 */
export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  return runRoutineTransition(request, context, (id) =>
    resubmitProposal(getProposalRepository(), id),
  );
}
