import { requireAdminSession } from "@/modules/auth/services/session";
import { applyNotificationAction } from "@/modules/curation/api/curation.controller";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { notificationActionSchema } from "@/modules/curation/domain/notification-action.schema";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";
import { isSameOriginRequest } from "@/modules/shared/http/origin-check";

export const dynamic = "force-dynamic";

/**
 * One-tap notification action (gaps-and-roadmap Phase E). The service worker
 * POSTs here when the admin taps "Aprovar"/"Rejeitar" on a push notification.
 *
 * Auth reuses the admin session cookie: a same-origin `fetch` from the service
 * worker carries the httpOnly session, so no new credential is introduced. The
 * guard mirrors the curation server actions (`role === "admin"`), keeping the
 * notification path as privileged as the admin UI and no more.
 */
export async function POST(request: Request): Promise<Response> {
  if (!(await requireAdminSession())) {
    return jsonError("Unauthorized", 401);
  }
  if (!isSameOriginRequest(request)) {
    return jsonError("Cross-site request rejected", 403);
  }
  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.reason === "too_large"
      ? jsonError("Payload too large", 413)
      : jsonError("Malformed JSON body", 400);
  }
  const parsed = notificationActionSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const result = await applyNotificationAction(
    { proposals: getProposalRepository(), drafts: getDraftRepository() },
    parsed.data,
  );
  if (result.ok) {
    return jsonOk({ applied: true });
  }
  return result.reason === "unsupported"
    ? jsonError("Unsupported action for this item", 400)
    : jsonError("Conflict: the item is not in the expected state", 409);
}
