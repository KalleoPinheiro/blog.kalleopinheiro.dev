/** Pure sorting + pagination helpers of the Local API (Payload semantics). */

import type { CmsDocument, PaginatedDocs } from "./document.types";
import { getByPath } from "./where";

export const DEFAULT_PAGE_LIMIT = 10;

/** Sorts by a field path; a leading "-" means descending. Stable for ties. */
export function sortDocs(
  docs: readonly CmsDocument[],
  sort: string,
): CmsDocument[] {
  const descending = sort.startsWith("-");
  const path = descending ? sort.slice(1) : sort;
  const direction = descending ? -1 : 1;
  return [...docs].sort((a, b) => {
    const left = getByPath(a, path);
    const right = getByPath(b, path);
    if (left === right) {
      return 0;
    }
    if (left === undefined || left === null) {
      return 1;
    }
    if (right === undefined || right === null) {
      return -1;
    }
    if (typeof left === "number" && typeof right === "number") {
      return (left - right) * direction;
    }
    return String(left).localeCompare(String(right)) * direction;
  });
}

/** Slices one page and builds the Payload-style pagination envelope. */
export function paginateDocs(
  docs: readonly CmsDocument[],
  limit: number = DEFAULT_PAGE_LIMIT,
  page = 1,
): Omit<PaginatedDocs, "docs"> & { readonly docs: readonly CmsDocument[] } {
  const safeLimit = Math.max(1, Math.floor(limit));
  const totalDocs = docs.length;
  const totalPages = Math.max(1, Math.ceil(totalDocs / safeLimit));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const start = (safePage - 1) * safeLimit;
  return {
    docs: docs.slice(start, start + safeLimit),
    totalDocs,
    limit: safeLimit,
    page: safePage,
    totalPages,
    hasPrevPage: safePage > 1,
    hasNextPage: safePage < totalPages,
    prevPage: safePage > 1 ? safePage - 1 : null,
    nextPage: safePage < totalPages ? safePage + 1 : null,
  };
}
