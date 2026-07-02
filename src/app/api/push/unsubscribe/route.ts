import { requireApiSession } from "@/modules/auth/services/session";
import { getPushSubscriptionRepository } from "@/modules/curation/data/push-subscription.repository";
import { unsubscribePushSchema } from "@/modules/curation/domain/push-subscription.schema";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";
import { isSameOriginRequest } from "@/modules/shared/http/origin-check";

export const dynamic = "force-dynamic";

/**
 * Removes a Web Push subscription by its endpoint (spec §5.3). Idempotent: an
 * already-absent endpoint still responds 200 with `removed: false` so the
 * client can clear local state without special-casing a 404.
 */
export async function POST(request: Request): Promise<Response> {
  const session = await requireApiSession();
  if (!session) {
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
  const parsed = unsubscribePushSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const removed = await getPushSubscriptionRepository().removeByEndpointForUser(
    parsed.data.endpoint,
    session.sub,
  );
  return jsonOk({ removed });
}
