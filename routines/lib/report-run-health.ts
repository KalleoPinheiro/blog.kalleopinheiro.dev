import type { RoutineName, RoutinesClient } from "./routines-client";

/** Minimal warn sink (pino's `log.warn(obj, msg)`), kept structural for tests. */
type WarnLogger = { warn(obj: unknown, msg: string): void };

/**
 * Reports a routine's run outcome to the app's run-health endpoint (Phase F),
 * best-effort: a failure to report must never change the routine's own exit
 * status, so it is logged and swallowed. Translating the boolean here keeps the
 * `ok`/`failed` mapping in one place across the three entrypoints.
 */
export async function reportRunHealth(
  client: Pick<RoutinesClient, "reportRun">,
  routine: RoutineName,
  failed: boolean,
  log: WarnLogger,
): Promise<void> {
  try {
    await client.reportRun(routine, failed ? "failed" : "ok");
  } catch (err) {
    log.warn({ err }, "run-health report failed");
  }
}
