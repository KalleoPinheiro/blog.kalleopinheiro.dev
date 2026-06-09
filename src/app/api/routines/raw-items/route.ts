import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import { ingestRawItem } from "@/modules/curation/api/curation.controller";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { createRawItemSchema } from "@/modules/curation/domain/raw-item.schema";
import {
  jsonError,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";
import { computeRequestFingerprint } from "@/modules/shared/idempotency/request-fingerprint";
import { withIdempotency } from "@/modules/shared/idempotency/with-idempotency";

export const dynamic = "force-dynamic";

const ROUTE = "/api/routines/raw-items";
const AUTH_SCOPE = "routine";

/**
 * Ingest routine endpoint (spec §5.2). Bearer-authenticated, idempotent per
 * `Idempotency-Key`, and content-deduplicated on the canonical `sourceUrl`.
 */
export async function POST(request: Request): Promise<Response> {
  if (!requireBearerToken(request)) {
    return jsonError("Unauthorized", 401);
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return jsonError("Missing Idempotency-Key header", 400);
  }

  const body = await readJsonBody(request);
  if (!body.ok) {
    return jsonError("Malformed JSON body", 400);
  }

  const parsed = createRawItemSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const fingerprint = computeRequestFingerprint({
    method: "POST",
    route: ROUTE,
    payload: parsed.data,
    authScope: AUTH_SCOPE,
  });

  const outcome = await withIdempotency(
    idempotencyKey,
    fingerprint,
    async () => {
      const result = await ingestRawItem(getRawItemRepository(), parsed.data);
      if (!result.ok) {
        return {
          status: 400,
          body: { success: false, error: { message: "Invalid sourceUrl" } },
        };
      }
      // No row returned → the URL was already ingested (dedup no-op).
      return result.created
        ? { status: 201, body: { success: true, data: result.created } }
        : {
            status: 200,
            body: { success: true, data: { deduplicated: true } },
          };
    },
  );

  switch (outcome.kind) {
    case "executed":
    case "replayed":
      return Response.json(outcome.body, { status: outcome.status });
    case "in_progress":
      return jsonError("Request already in progress", 409);
    default:
      return jsonError("Idempotency-Key reused for a different request", 409);
  }
}
