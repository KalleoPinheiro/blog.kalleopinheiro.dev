import { requireApiSession } from "@/modules/auth/services/session";
import { getPushSubscriptionRepository } from "@/modules/curation/data/push-subscription.repository";
import { subscribePushSchema } from "@/modules/curation/domain/push-subscription.schema";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";
import { isSameOriginRequest } from "@/modules/shared/http/origin-check";

export const dynamic = "force-dynamic";

/**
 * Registers (upserts) a Web Push subscription for the authenticated admin
 * (spec §5.3). The client sends only its endpoint and keys; the server binds
 * the subscription to the session user (`userId`) and records the `User-Agent`,
 * so a client cannot register a subscription under another user's id.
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
  const parsed = subscribePushSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const subscription = await getPushSubscriptionRepository().register({
    ...parsed.data,
    userId: session.sub,
    userAgent: request.headers.get("user-agent"),
  });
  return jsonOk(subscription, 201);
}
