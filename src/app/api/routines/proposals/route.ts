import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import { submitProposal } from "@/modules/curation/api/curation.controller";
import { withCurationTransaction } from "@/modules/curation/data/curation.transaction";
import { createProposalSchema } from "@/modules/curation/domain/proposal.schema";
import { notifyNewSubmission } from "@/modules/notifications/services/notify";
import {
  jsonError,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";
import { computeRequestFingerprint } from "@/modules/shared/idempotency/request-fingerprint";
import { withIdempotency } from "@/modules/shared/idempotency/with-idempotency";

export const dynamic = "force-dynamic";

const ROUTE = "/api/routines/proposals";
const AUTH_SCOPE = "routine";

/**
 * Submit-proposal routine endpoint (spec §5.2). Bearer-authenticated, idempotent
 * per `Idempotency-Key`. Atomically consumes the source RawItem (queued →
 * ideated) with the Proposal insert (G2), and best-effort notifies the admin
 * post-commit (G6).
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

  const parsed = createProposalSchema.safeParse(body.value);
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
      const result = await submitProposal(withCurationTransaction, parsed.data);
      if (!result.ok) {
        return {
          status: 409,
          body: {
            success: false,
            error: { message: "Source RawItem is not queued" },
          },
        };
      }
      // G6: post-commit, best-effort — a notification failure never fails the
      // submission, and the handler runs once so a replay won't re-notify.
      await safeNotify(result.proposal.id, result.proposal.title);
      return { status: 201, body: { success: true, data: result.proposal } };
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

async function safeNotify(id: string, title: string): Promise<void> {
  try {
    await notifyNewSubmission({ kind: "proposal", id, title });
  } catch {
    // best-effort (G6): a push failure must never fail the submission
  }
}
