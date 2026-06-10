import { z } from "zod";
import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import type { TransitionResult } from "@/modules/curation/api/curation.controller";
import { jsonError, jsonOk } from "@/modules/shared/http/http";

/** Next.js dynamic route context carrying the `{id}` path param. */
export type RouteContext = { params: Promise<{ id: string }> };

const idSchema = z.uuid();

/**
 * Shared orchestration for Bearer-authenticated routine `PATCH` transition
 * endpoints (e.g. the §5.2 resubmit routes): Bearer guard (401) → UUID `id`
 * validation (400) → run the compare-and-set transition. A matched transition
 * returns 200 with the updated entity; a no-op CAS (wrong state / not found)
 * maps to 409. These endpoints carry no body and are not idempotency-keyed
 * (only routine `POST`s are, per spec §5.2).
 */
export async function runRoutineTransition<T>(
  request: Request,
  context: RouteContext,
  transition: (id: string) => Promise<TransitionResult<T>>,
): Promise<Response> {
  if (!requireBearerToken(request)) {
    return jsonError("Unauthorized", 401);
  }

  const parsed = idSchema.safeParse((await context.params).id);
  if (!parsed.success) {
    return jsonError("Invalid id", 400);
  }

  const result = await transition(parsed.data);
  return result.ok
    ? jsonOk(result.entity)
    : jsonError("Transition not allowed in the current state", 409);
}
