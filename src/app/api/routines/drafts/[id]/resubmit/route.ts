import { resubmitDraft } from "@/modules/curation/api/curation.controller";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import {
  type RouteContext,
  runRoutineTransition,
} from "@/modules/routines/api/routine-transition";

export const dynamic = "force-dynamic";

/**
 * Re-submit a Draft after an edit request (spec §5.2):
 * `edit_requested → pending`. 409 if the draft is not in `edit_requested`.
 */
export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  return runRoutineTransition(request, context, (id) =>
    resubmitDraft(getDraftRepository(), id),
  );
}
