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
): string {
  logger.warn(
    { scope: "database", entityName, entityId, field: fieldName },
    `Missing ${fieldName} on ${entityName}`,
  );
  return new Date().toISOString();
}
