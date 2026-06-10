import { submitProposal } from "@/modules/curation/api/curation.controller";
import { withCurationTransaction } from "@/modules/curation/data/curation.transaction";
import { createProposalSchema } from "@/modules/curation/domain/proposal.schema";
import { notifyNewSubmission } from "@/modules/notifications/services/notify";
import { runRoutinePost } from "@/modules/routines/api/routine-post";

export const dynamic = "force-dynamic";

/**
 * Submit-proposal routine endpoint (spec §5.2). Atomically consumes the source
 * RawItem (queued → ideated) with the Proposal insert (G2), and best-effort
 * notifies the admin post-commit (G6).
 */
export async function POST(request: Request): Promise<Response> {
  return runRoutinePost(request, {
    route: "/api/routines/proposals",
    schema: createProposalSchema,
    handle: async (data) => {
      const result = await submitProposal(withCurationTransaction, data);
      if (!result.ok) {
        return {
          status: 409,
          body: {
            success: false,
            error: { message: "Source RawItem is not queued" },
          },
        };
      }
      // G6: post-commit, best-effort, fire-and-forget — the notifier must not
      // delay the response, and a failure never fails the submission. The
      // handler runs once (replays don't re-run it), so it won't re-notify.
      void safeNotify(result.proposal.id, result.proposal.title);
      return { status: 201, body: { success: true, data: result.proposal } };
    },
  });
}

async function safeNotify(id: string, title: string): Promise<void> {
  try {
    await notifyNewSubmission({ kind: "proposal", id, title });
  } catch {
    // best-effort (G6): a push failure must never fail the submission
  }
}
