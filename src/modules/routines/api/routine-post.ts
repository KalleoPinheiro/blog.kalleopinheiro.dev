import type { ZodType } from "zod";
import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import {
  jsonError,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";
import type { StoredResponse } from "@/modules/shared/idempotency/idempotency.types";
import { computeRequestFingerprint } from "@/modules/shared/idempotency/request-fingerprint";
import { withIdempotency } from "@/modules/shared/idempotency/with-idempotency";

const AUTH_SCOPE = "routine";

/** Per-route wiring for a Bearer-authenticated, idempotent routine `POST`. */
export interface RoutinePostConfig<T> {
  /** Stable route path; part of the idempotency fingerprint. */
  readonly route: string;
  /** Validates the JSON body and narrows it to the handler's input. */
  readonly schema: ZodType<T>;
  /**
   * Optional transform of the parsed data into the fingerprint payload (e.g.
   * canonicalizing a URL) so semantically identical requests hash the same.
   * Defaults to the parsed data unchanged.
   */
  readonly fingerprintPayload?: (data: T) => unknown;
  /** Runs the (idempotent) side effect and returns the response to store. */
  readonly handle: (data: T) => Promise<StoredResponse>;
}

/**
 * Shared orchestration for routine `POST` endpoints (spec §5.2): Bearer guard →
 * required `Idempotency-Key` → JSON/Zod validation → request fingerprint →
 * `withIdempotency`. Maps the idempotency outcome to a Response (executed/
 * replayed return the stored status+body; in-progress and a fingerprint
 * conflict both map to 409).
 */
export async function runRoutinePost<T>(
  request: Request,
  config: RoutinePostConfig<T>,
): Promise<Response> {
  if (!requireBearerToken(request)) {
    return jsonError("Unauthorized", 401);
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return jsonError("Missing Idempotency-Key header", 400);
  }

  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.reason === "too_large"
      ? jsonError("Payload too large", 413)
      : jsonError("Malformed JSON body", 400);
  }

  const parsed = config.schema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const fingerprint = computeRequestFingerprint({
    method: "POST",
    route: config.route,
    payload: config.fingerprintPayload
      ? config.fingerprintPayload(parsed.data)
      : parsed.data,
    authScope: AUTH_SCOPE,
  });

  const outcome = await withIdempotency(idempotencyKey, fingerprint, () =>
    config.handle(parsed.data),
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
