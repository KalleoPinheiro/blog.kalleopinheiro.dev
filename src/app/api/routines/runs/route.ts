import { notifyRoutineFailing } from "@/modules/notifications/services/notify";
import { runRoutinePost } from "@/modules/routines/api/routine-post";
import { getRoutineHealthRepository } from "@/modules/routines/data/routine-health.repository";
import {
  DEFAULT_FAILURE_ALERT_THRESHOLD,
  recordRoutineRun,
} from "@/modules/routines/health/record-routine-run";
import { reportRoutineRunSchema } from "@/modules/routines/health/routine-run.schema";
import { pruneExpiredIdempotencyKeys } from "@/modules/shared/idempotency/prune-idempotency";

export const dynamic = "force-dynamic";

/**
 * Resolves the consecutive-failure alert threshold from the environment,
 * falling back to the default when unset or not a positive integer.
 */
function resolveFailureAlertThreshold(): number {
  const raw = Number(process.env.ROUTINE_FAILURE_ALERT_THRESHOLD);
  return Number.isInteger(raw) && raw > 0
    ? raw
    : DEFAULT_FAILURE_ALERT_THRESHOLD;
}

/**
 * Run-health report endpoint (Phase F). Bearer-authenticated and idempotent per
 * `Idempotency-Key`; each routine reports `ok`/`failed` after a run. A success
 * resets the streak; a failure increments it and, on first crossing the
 * threshold, pushes a best-effort alert to the admin.
 */
export async function POST(request: Request): Promise<Response> {
  return runRoutinePost(request, {
    route: "/api/routines/runs",
    schema: reportRoutineRunSchema,
    handle: async (data) => {
      const outcome = await recordRoutineRun(
        getRoutineHealthRepository(),
        notifyRoutineFailing,
        data,
        resolveFailureAlertThreshold(),
      );
      // Best-effort ledger housekeeping piggy-backed on the daily run report
      // (a low-frequency, authenticated hook). Never throws; failure is ignored.
      await pruneExpiredIdempotencyKeys();
      return { status: 200, body: { success: true, data: outcome } };
    },
  });
}
