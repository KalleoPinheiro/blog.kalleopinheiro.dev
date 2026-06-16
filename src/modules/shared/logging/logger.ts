import { pino, stdSerializers } from "pino";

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
  level: process.env.LOG_LEVEL?.trim() || "info",
  serializers: { err: stdSerializers.err },
});
