/**
 * Payload-style where-query contract. A `Where` maps dot-notation field paths
 * to operator conditions, with `and`/`or` for nesting:
 *
 * `{ and: [{ title: { like: "cms" } }, { featured: { equals: true } }] }`
 */

export const WHERE_OPERATORS = [
  "equals",
  "not_equals",
  "in",
  "not_in",
  "like",
  "contains",
  "exists",
  "greater_than",
  "greater_than_equal",
  "less_than",
  "less_than_equal",
] as const;

export type WhereOperator = (typeof WHERE_OPERATORS)[number];

/** A single field condition, e.g. `{ equals: "cms" }`. */
export type WhereCondition = Partial<Record<WhereOperator, unknown>>;

export interface Where {
  readonly and?: readonly Where[];
  readonly or?: readonly Where[];
  readonly [path: string]: WhereCondition | readonly Where[] | undefined;
}
