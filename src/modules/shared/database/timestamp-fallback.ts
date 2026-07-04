import { logger } from "@/modules/shared/logging/logger";

/**
 * Fallback handler for missing timestamps in database rows. Logs a diagnostic
 * warning and returns the current time as ISO string. Used when a field marked
 * as notNull in the schema contains null/undefined (data integrity issue).
 */
export function logMissingTimestamp(
  entityName: string,
  entityId: string,
  fieldName: string,
  log: Pick<typeof logger, "warn"> = logger,
): string {
  log.warn(
    { scope: "database", entityName, entityId, field: fieldName },
    `Missing ${fieldName} on ${entityName}`,
  );
  return new Date().toISOString();
}

/**
 * Safely converts a nullable Date to ISO string with fallback logging.
 * Handles the common pattern: `row.field?.toISOString() ?? logMissingTimestamp(...)`.
 */
export function toIsoOrFallback(
  date: Date | null | undefined,
  entityName: string,
  entityId: string,
  fieldName: string,
  log: Pick<typeof logger, "warn"> = logger,
): string {
  return (
    date?.toISOString() ??
    logMissingTimestamp(entityName, entityId, fieldName, log)
  );
}
