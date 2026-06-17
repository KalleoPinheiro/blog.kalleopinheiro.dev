import type { RoutineHealthRepository } from "@/modules/routines/data/routine-health.repository";
import type {
  ReportRoutineRunInput,
  RoutineName,
} from "@/modules/routines/health/routine-run.schema";

/** Default streak length that triggers an alert (Phase F decision: 3). */
export const DEFAULT_FAILURE_ALERT_THRESHOLD = 3;

/** What a single run report resolves to. */
export interface RoutineRunOutcome {
  /** The routine's consecutive-failure streak after this report. */
  readonly consecutiveFailures: number;
  /** Whether this report crossed the threshold and fired an alert. */
  readonly alerted: boolean;
}

/** Side-effecting notifier invoked once when a streak crosses the threshold. */
export type RoutineFailureNotifier = (input: {
  readonly routine: RoutineName;
  readonly consecutiveFailures: number;
}) => Promise<void>;

/**
 * Records a routine run outcome and alerts on sustained failure (Phase F).
 *
 * A successful run resets the streak to 0. A failure increments it; the alert
 * fires **exactly once**, when the streak first equals the threshold — not on
 * every subsequent failure — so a persistently broken routine doesn't spam the
 * admin. Dependencies (repository, notifier) are injected so the policy is
 * unit-testable without a database or push infrastructure.
 */
export async function recordRoutineRun(
  repo: RoutineHealthRepository,
  notify: RoutineFailureNotifier,
  input: ReportRoutineRunInput,
  threshold: number = DEFAULT_FAILURE_ALERT_THRESHOLD,
): Promise<RoutineRunOutcome> {
  if (input.status === "ok") {
    await repo.reset(input.routine);
    return { consecutiveFailures: 0, alerted: false };
  }

  const state = await repo.recordFailure(input.routine);
  // Alert once the streak reaches the threshold and no alert has been delivered
  // for it yet. `markAlerted` runs only after a successful `notify`, so a failed
  // delivery is retried on the next failure instead of being lost — and the
  // `alerted` flag keeps a sustained outage from re-alerting on every run.
  if (state.consecutiveFailures >= threshold && !state.alerted) {
    await notify({
      routine: input.routine,
      consecutiveFailures: state.consecutiveFailures,
    });
    await repo.markAlerted(input.routine);
    return { consecutiveFailures: state.consecutiveFailures, alerted: true };
  }
  return { consecutiveFailures: state.consecutiveFailures, alerted: false };
}
