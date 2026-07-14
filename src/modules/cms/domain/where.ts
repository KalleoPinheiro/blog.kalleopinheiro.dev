import {
  WHERE_OPERATORS,
  type Where,
  type WhereCondition,
  type WhereOperator,
} from "./where.types";

/** Reads a dot-notation path (e.g. "meta.title") from a document. */
export function getByPath(
  data: Readonly<Record<string, unknown>>,
  path: string,
): unknown {
  return path.split(".").reduce<unknown>((value, segment) => {
    if (value === null || value === undefined || typeof value !== "object") {
      return undefined;
    }
    return (value as Record<string, unknown>)[segment];
  }, data);
}

function isWhereOperator(key: string): key is WhereOperator {
  return (WHERE_OPERATORS as readonly string[]).includes(key);
}

function compare(value: unknown, expected: unknown): number | null {
  if (typeof value === "number" && typeof expected === "number") {
    return value - expected;
  }
  if (typeof value === "string" && typeof expected === "string") {
    return value < expected ? -1 : value > expected ? 1 : 0;
  }
  return null;
}

function looseEquals(value: unknown, expected: unknown): boolean {
  if (Array.isArray(value) || Array.isArray(expected)) {
    return JSON.stringify(value) === JSON.stringify(expected);
  }
  return value === expected;
}

function matchesOperator(
  operator: WhereOperator,
  value: unknown,
  expected: unknown,
): boolean {
  switch (operator) {
    case "equals":
      return looseEquals(value, expected);
    case "not_equals":
      return !looseEquals(value, expected);
    case "in":
      return Array.isArray(expected) && expected.some((item) => item === value);
    case "not_in":
      return (
        Array.isArray(expected) && !expected.some((item) => item === value)
      );
    case "like":
      return (
        typeof value === "string" &&
        typeof expected === "string" &&
        value.toLowerCase().includes(expected.toLowerCase())
      );
    case "contains":
      if (Array.isArray(value)) {
        return value.some((item) => item === expected);
      }
      return (
        typeof value === "string" &&
        typeof expected === "string" &&
        value.toLowerCase().includes(expected.toLowerCase())
      );
    case "exists": {
      const exists = value !== undefined && value !== null;
      return expected === true || expected === "true" ? exists : !exists;
    }
    case "greater_than": {
      const order = compare(value, expected);
      return order !== null && order > 0;
    }
    case "greater_than_equal": {
      const order = compare(value, expected);
      return order !== null && order >= 0;
    }
    case "less_than": {
      const order = compare(value, expected);
      return order !== null && order < 0;
    }
    case "less_than_equal": {
      const order = compare(value, expected);
      return order !== null && order <= 0;
    }
  }
}

function matchesCondition(condition: WhereCondition, value: unknown): boolean {
  return Object.entries(condition).every(([operator, expected]) => {
    if (!isWhereOperator(operator)) {
      return false;
    }
    return matchesOperator(operator, value, expected);
  });
}

/**
 * Pure where-matcher shared by every adapter: the in-memory store filters with
 * it directly, and the Postgres adapter applies it after narrowing rows by
 * collection (JSONB documents keep a per-operator SQL compiler out of scope —
 * documented trade-off in docs/cms.md).
 */
export function matchesWhere(
  where: Where,
  data: Readonly<Record<string, unknown>>,
): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (value === undefined) {
      return true;
    }
    if (key === "and") {
      return (value as readonly Where[]).every((child) =>
        matchesWhere(child, data),
      );
    }
    if (key === "or") {
      const children = value as readonly Where[];
      return (
        children.length === 0 ||
        children.some((child) => matchesWhere(child, data))
      );
    }
    return matchesCondition(value as WhereCondition, getByPath(data, key));
  });
}

/** Combines two optional where clauses with AND (access-filter composition). */
export function combineWhere(
  base: Where | undefined,
  extra: Where | undefined,
): Where | undefined {
  if (!base) {
    return extra;
  }
  if (!extra) {
    return base;
  }
  return { and: [base, extra] };
}

type MutableWhere = { [key: string]: unknown };

/**
 * Parses the REST `where` query params. Two forms are accepted:
 *
 * - JSON: `?where={"title":{"equals":"cms"}}`
 * - Bracket (qs-style): `?where[title][equals]=cms`,
 *   `?where[or][0][status][equals]=draft`
 *
 * Returns `undefined` when no where params are present, and
 * `{ ok: false }` when present but unparseable.
 */
export function parseWhereParam(
  searchParams: URLSearchParams,
):
  | { readonly ok: true; readonly where: Where | undefined }
  | { readonly ok: false } {
  const json = searchParams.get("where");
  if (json !== null) {
    try {
      const parsed: unknown = JSON.parse(json);
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return { ok: false };
      }
      return { ok: true, where: parsed as Where };
    } catch {
      return { ok: false };
    }
  }

  const root: MutableWhere = {};
  let found = false;
  for (const [rawKey, rawValue] of searchParams.entries()) {
    if (!rawKey.startsWith("where[")) {
      continue;
    }
    const path = parseBracketPath(rawKey);
    if (!path) {
      return { ok: false };
    }
    found = true;
    assignBracketValue(root, path, coerceScalar(rawValue));
  }
  if (!found) {
    return { ok: true, where: undefined };
  }
  return { ok: true, where: normalizeArrays(root) as Where };
}

/** "where[or][0][a][equals]" → ["or", "0", "a", "equals"]. */
function parseBracketPath(key: string): readonly string[] | null {
  const matches = key.slice("where".length).match(/\[([^\]]+)\]/g);
  if (!matches || matches.length === 0) {
    return null;
  }
  return matches.map((segment) => segment.slice(1, -1));
}

function assignBracketValue(
  root: MutableWhere,
  path: readonly string[],
  value: unknown,
): void {
  let cursor = root;
  for (const segment of path.slice(0, -1)) {
    const existing = cursor[segment];
    if (existing === null || typeof existing !== "object") {
      cursor[segment] = {};
    }
    cursor = cursor[segment] as MutableWhere;
  }
  cursor[path[path.length - 1]] = value;
}

/** Query strings carry only strings; coerce the JSON-obvious scalars. */
function coerceScalar(value: string): unknown {
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  if (value === "null") {
    return null;
  }
  if (value !== "" && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return value;
}

/** Turns numeric-keyed objects (from `[0]`, `[1]` brackets) into arrays. */
function normalizeArrays(node: unknown): unknown {
  if (node === null || typeof node !== "object") {
    return node;
  }
  const record = node as MutableWhere;
  const keys = Object.keys(record);
  const isArrayLike = keys.length > 0 && keys.every((key) => /^\d+$/.test(key));
  if (isArrayLike) {
    return keys
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => normalizeArrays(record[key]));
  }
  const result: MutableWhere = {};
  for (const key of keys) {
    result[key] = normalizeArrays(record[key]);
  }
  return result;
}
