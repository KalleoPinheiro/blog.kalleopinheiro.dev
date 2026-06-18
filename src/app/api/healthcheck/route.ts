import type { Healthcheck } from "@/modules/posts/domain/post.types";
import { checkDatabase } from "@/modules/shared/database/health";

export const dynamic = "force-dynamic";

/**
 * Readiness probe: liveness metadata plus a database reachability check. Returns
 * 200 when the database is reachable and 503 (`degraded`) when it is not, so an
 * orchestrator or smoke test can tell a deployed instance apart from one that
 * booted but cannot serve data.
 */
export async function GET(): Promise<Response> {
  const database = await checkDatabase();
  const status = database.status === "ok" ? "ok" : "degraded";
  const payload: Healthcheck = {
    status,
    uptimeSeconds: process.uptime(),
    timestamp: new Date().toISOString(),
    database,
  };
  return Response.json(payload, { status: status === "ok" ? 200 : 503 });
}
