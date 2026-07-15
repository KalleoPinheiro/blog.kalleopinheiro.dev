import type { Access, AccessArgs } from "../domain/collection.types";
import type { Where } from "../domain/where.types";

/** Outcome of evaluating an access function. */
export interface AccessResult {
  readonly allowed: boolean;
  /** Row-level constraint to AND into the query (read access only). */
  readonly where?: Where;
}

/**
 * Evaluates a collection/global access function. Absent access falls back to
 * the Payload default: any authenticated actor is allowed. A returned `Where`
 * allows the operation but constrains it to matching documents.
 */
export async function evaluateAccess(
  access: Access | undefined,
  args: AccessArgs,
): Promise<AccessResult> {
  if (!access) {
    return { allowed: args.user !== null };
  }
  const result = await access(args);
  if (typeof result === "boolean") {
    return { allowed: result };
  }
  return { allowed: true, where: result };
}
