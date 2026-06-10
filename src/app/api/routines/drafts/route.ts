import { submitDraft } from "@/modules/curation/api/curation.controller";
import { withCurationTransaction } from "@/modules/curation/data/curation.transaction";
import { createDraftSchema } from "@/modules/curation/domain/draft.schema";
import { notifyNewSubmission } from "@/modules/notifications/services/notify";
import { runRoutinePost } from "@/modules/routines/api/routine-post";

export const dynamic = "force-dynamic";

/**
 * Submit-draft routine endpoint (spec §5.2). Atomically consumes the parent
 * Proposal (approved → drafted) with the Draft insert (G2/G3), and best-effort
 * notifies the admin post-commit (G6).
 */
export async function POST(request: Request): Promise<Response> {
  return runRoutinePost(request, {
    route: "/api/routines/drafts",
    schema: createDraftSchema,
    handle: async (data) => {
      const result = await submitDraft(withCurationTransaction, data);
      if (!result.ok) {
        return {
          status: 409,
          body: {
            success: false,
            error: { message: "Parent Proposal is not approved" },
          },
        };
      }
      // G6: post-commit, best-effort, fire-and-forget — the notifier must not
      // delay the response, and a failure never fails the submission. The
      // handler runs once (replays don't re-run it), so it won't re-notify.
      void safeNotify(result.draft.id, result.draft.title);
      return { status: 201, body: { success: true, data: result.draft } };
    },
  });
}

async function safeNotify(id: string, title: string): Promise<void> {
  try {
    await notifyNewSubmission({ kind: "draft", id, title });
  } catch {
    // best-effort (G6): a push failure must never fail the submission
  }
}
