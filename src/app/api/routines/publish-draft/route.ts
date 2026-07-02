import { revalidateTag } from "next/cache";
import { publishDraft } from "@/modules/curation/api/curation.controller";
import { withPublishTransaction } from "@/modules/curation/data/publish.transaction";
import { publishDraftInputSchema } from "@/modules/curation/domain/publish-draft.schema";
import { runPublishSideEffects } from "@/modules/curation/services/publish-side-effects";
import { HOME_POSTS_CACHE_TAG } from "@/modules/posts/services/home-posts-cache";
import { runRoutinePost } from "@/modules/routines/api/routine-post";

export const dynamic = "force-dynamic";

/**
 * Publish-draft routine endpoint (spec §2.5). Atomically creates the Post and
 * transitions the Draft (`approved → published`, G2), then runs the same
 * best-effort side effects (cover-image, LinkedIn, notification) as the admin
 * publish action (Fase 1) so both paths stay in sync.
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
      await runPublishSideEffects({ post: result.post, draft: result.draft });
      revalidateTag(HOME_POSTS_CACHE_TAG, "max");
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
