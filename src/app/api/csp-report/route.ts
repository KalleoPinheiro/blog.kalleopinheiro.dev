import { jsonBodyError, readJsonBody } from "@/modules/shared/http/http";
import { logger } from "@/modules/shared/logging/logger";

export const dynamic = "force-dynamic";

/**
 * Collects `Content-Security-Policy(-Report-Only)` violation reports (S1,
 * Fase 8 follow-up) so real production traffic can be aggregated before
 * promoting the policy from Report-Only to enforce — without a `report-uri`,
 * violations only ever surfaced in each visitor's own devtools console.
 * Best-effort like the rest of this module's side effects: a malformed body
 * is dropped rather than surfaced as an error, since the reporting browser
 * never reads the response.
 */
export async function POST(request: Request): Promise<Response> {
  const body = await readJsonBody(request);
  if (!body.ok) {
    if (body.reason === "too_large") {
      return jsonBodyError(body.reason);
    }
    return new Response(null, { status: 204 });
  }
  logger.warn(
    { scope: "csp-report", report: body.value },
    "CSP violation reported",
  );
  return new Response(null, { status: 204 });
}
