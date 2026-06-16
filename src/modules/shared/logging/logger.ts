import { type LevelWithSilent, pino, stdSerializers } from "pino";

/** The standard pino levels (plus `silent`) accepted for `LOG_LEVEL`. */
const VALID_LEVELS = new Set<LevelWithSilent>([
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
]);

/**
 * Resolves the pino log level from a raw `LOG_LEVEL` value, falling back to
 * `info` when it is missing or not a standard level. Without this guard a typo
 * (e.g. `warnn`) is treated by pino as an undefined custom level and silently
 * suppresses output instead of failing — so validate against an allowlist.
 */
export function resolveLogLevel(raw: string | undefined): LevelWithSilent {
  const level = raw?.trim().toLowerCase();
  return level && VALID_LEVELS.has(level as LevelWithSilent)
    ? (level as LevelWithSilent)
    : "info";
}

/**
 * Server-side structured logger (gaps-and-roadmap Phase F observability). A
 * single pino instance shared by the Next.js server modules so their output is
 * queryable JSON (level, time, pid, hostname) instead of free-text `console`
 * lines. The level follows `LOG_LEVEL` (default `info`); errors logged under the
 * `err` key are serialized to `{ type, message, stack }`.
 *
 * Callers add a `scope` field to group records by area, e.g.
 * `logger.warn({ scope: "push-delivery", ... }, "…")`.
 */
export const logger = pino({
  name: "blog",
  level: resolveLogLevel(process.env.LOG_LEVEL),
  serializers: { err: stdSerializers.err },
});
