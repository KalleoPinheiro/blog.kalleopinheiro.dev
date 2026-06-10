import { publishDraft } from "@/modules/curation/api/curation.controller";
import { withPublishTransaction } from "@/modules/curation/data/publish.transaction";
import { publishDraftInputSchema } from "@/modules/curation/domain/publish-draft.schema";
import {
  type DraftPublishedSummary,
  notifyDraftPublished,
} from "@/modules/notifications/services/notify";
import { runRoutinePost } from "@/modules/routines/api/routine-post";

export const dynamic = "force-dynamic";

/**
 * Publish-draft routine endpoint (spec §2.5). Atomically creates the Post and
 * transitions the Draft (`approved → published`, G2), then best-effort notifies
 * for cover-image generation and LinkedIn (G6-style fire-and-forget).
 */
export async function POST(request: Request): Promise<Response> {
  return runRoutinePost(request, {
    route: "/api/routines/publish-draft",
    schema: publishDraftInputSchema,
    handle: async (data) => {
      const result = await publishDraft(withPublishTransaction, data.draftId);
      if (!result.ok) {
        const message =
          result.reason === "slug_taken"
            ? "Slug is already taken by another post"
            : result.reason === "invalid_category"
              ? "Draft category is not a valid Post category"
              : "Draft is not in approved state";
        return { status: 409, body: { success: false, error: { message } } };
      }
      // Best-effort post-publish notifications (cover-image + LinkedIn stubs).
      void safeNotifyPublished({
        postId: result.post.id,
        title: result.post.title,
        slug: result.post.slug,
      });
      return {
        status: 201,
        body: {
          success: true,
          data: { post: result.post, draft: result.draft },
        },
      };
    },
  });
}

async function safeNotifyPublished(
  summary: DraftPublishedSummary,
): Promise<void> {
  try {
    await notifyDraftPublished(summary);
  } catch {
    // best-effort: a notification failure must never fail the publish
  }
}
