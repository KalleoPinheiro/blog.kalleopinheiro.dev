import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import type { Healthcheck } from "@/modules/posts/domain/post.types";
import { checkDatabase } from "@/modules/shared/database/health";

export const dynamic = "force-dynamic";

/**
 * Readiness probe: liveness metadata plus a database reachability check. Returns
 * 200 when the database is reachable and 503 (`degraded`) when it is not, so an
 * orchestrator or smoke test can tell a deployed instance apart from one that
 * booted but cannot serve data.
 *
 * Unauthenticated callers (spec S6) get only `{ status }` — enough for an
 * orchestrator's liveness check — since uptime and the DB mode are internal
 * details that shouldn't be exposed to the public internet. The same
 * `ROUTINES_API_KEY` Bearer used by the routine endpoints unlocks the full
 * payload for monitoring.
 */
export async function GET(request: Request): Promise<Response> {
  const database = await checkDatabase();
  const status = database.status === "ok" ? "ok" : "degraded";
  const httpStatus = status === "ok" ? 200 : 503;

  if (!requireBearerToken(request)) {
    return Response.json({ status }, { status: httpStatus });
  }

  const payload: Healthcheck = {
    status,
    uptimeSeconds: process.uptime(),
    timestamp: new Date().toISOString(),
    database,
  };
  return Response.json(payload, { status: httpStatus });
}
