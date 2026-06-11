import type { ZodType } from "zod";
import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import {
  jsonError,
  jsonOk,
  zodErrorResponse,
} from "@/modules/shared/http/http";

/** Per-route wiring for a Bearer-authenticated routine list (`GET`). */
export interface RoutineListConfig<TStatus> {
  /** Validates the optional `?status=` filter and narrows it. */
  readonly statusSchema: ZodType<TStatus>;
  /** Returns the entities, optionally narrowed to a single status. */
  readonly list: (status: TStatus | undefined) => Promise<unknown[]>;
}

/**
 * Shared orchestration for routine `GET` list endpoints (spec §5.2): Bearer
 * guard → optional `?status=` validation → list. Routines (ideate/enrich) read
 * the queue over HTTP through these, mirroring the Bearer boundary of the POST
 * endpoints. An absent `status` lists every entity; an invalid one is a 400.
 */
export async function runRoutineList<TStatus>(
  request: Request,
  config: RoutineListConfig<TStatus>,
): Promise<Response> {
  if (!requireBearerToken(request)) {
    return jsonError("Unauthorized", 401);
  }

  const raw = new URL(request.url).searchParams.get("status");
  let status: TStatus | undefined;
  if (raw !== null) {
    const parsed = config.statusSchema.safeParse(raw);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }
    status = parsed.data;
  }

  const items = await config.list(status);
  return jsonOk(items);
}
