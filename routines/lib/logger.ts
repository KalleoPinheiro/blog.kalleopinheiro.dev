import {
  type DestinationStream,
  type Logger,
  type LoggerOptions,
  pino,
  stdSerializers,
} from "pino";
import type { RoutineLogger } from "./run-ingest";

/**
 * Structured JSON logging for the routine runs (gaps-and-roadmap Phase F).
 * Wraps pino behind the existing {@link RoutineLogger} surface so the
 * orchestrators keep their `console`-shaped calls, while the entrypoints get a
 * real pino instance for the structured run-summary line. Emitting JSON (with
 * level, time, pid, hostname, and the routine `name`) makes the daily cron's
 * output queryable instead of free-text `console` lines.
 */
export interface RoutineLogging {
  /** Console-shaped adapter handed to the orchestrators (`run-*`). */
  readonly logger: RoutineLogger;
  /** Underlying pino logger for structured records (e.g. the run summary). */
  readonly log: Logger;
}

/** Maps a console-style `(message, extra?)` call onto a pino level. */
function emit(
  target: Logger,
  level: "info" | "warn" | "error",
  args: readonly unknown[],
): void {
  const [first, extra] = args;
  const message = typeof first === "string" ? first : String(first);
  if (extra instanceof Error) {
    target[level]({ err: extra }, message);
  } else if (extra !== undefined) {
    target[level]({ detail: extra }, message);
  } else {
    target[level](message);
  }
}

/**
 * Creates the routine logging pair for a named routine. `destination` is
 * injectable so tests can capture the JSON; production defaults to pino's
 * stdout stream. The level follows `LOG_LEVEL` (default `info`).
 */
export function createRoutineLogging(
  name: string,
  destination?: DestinationStream,
): RoutineLogging {
  const options: LoggerOptions = {
    name,
    level: process.env.LOG_LEVEL?.trim() || "info",
    serializers: { err: stdSerializers.err },
  };
  const log = destination ? pino(options, destination) : pino(options);

  const logger: RoutineLogger = {
    log: (...args: unknown[]) => emit(log, "info", args),
    warn: (...args: unknown[]) => emit(log, "warn", args),
    error: (...args: unknown[]) => emit(log, "error", args),
  };

  return { logger, log };
}
