/**
 * Document, query, and result contracts of the CMS Local API. Every operation
 * returns a discriminated result value (never throws for expected outcomes),
 * mirroring the curation module's result-type discipline.
 */

import type { Where } from "./where.types";

/** A stored CMS document: server-managed envelope + config-driven data. */
export interface CmsDocument {
  readonly id: string;
  readonly [key: string]: unknown;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Draft workflow status (present only on collections with `versions.drafts`). */
export type DocumentStatus = "draft" | "published";

/** The authenticated actor: a doc of an auth collection, or the blog admin. */
export interface CmsUser {
  readonly id: string;
  readonly collection: string;
  readonly email: string;
  readonly [key: string]: unknown;
}

/** Common read options shared by find/findById. */
export interface ReadOptions {
  /** Relationship population depth (0 = ids only). Default 1. */
  readonly depth?: number;
  /** Locale to read localized fields in; "all" returns the full locale map. */
  readonly locale?: string;
  /** When true, prefer the newest draft version over the published doc. */
  readonly draft?: boolean;
}

export interface FindQuery extends ReadOptions {
  readonly where?: Where;
  readonly limit?: number;
  readonly page?: number;
  /** Field name, prefixed with "-" for descending (e.g. "-createdAt"). */
  readonly sort?: string;
}

/** Payload-style paginated result envelope. */
export interface PaginatedDocs {
  readonly docs: readonly CmsDocument[];
  readonly totalDocs: number;
  readonly limit: number;
  readonly page: number;
  readonly totalPages: number;
  readonly hasPrevPage: boolean;
  readonly hasNextPage: boolean;
  readonly prevPage: number | null;
  readonly nextPage: number | null;
}

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

/** Expected failure outcomes of any CMS operation. */
export type CmsFailure =
  | { readonly ok: false; readonly reason: "not_found" }
  | { readonly ok: false; readonly reason: "forbidden" }
  | { readonly ok: false; readonly reason: "unknown_collection" }
  | { readonly ok: false; readonly reason: "unknown_global" }
  | {
      readonly ok: false;
      readonly reason: "invalid";
      readonly issues: readonly ValidationIssue[];
    };

export type CmsResult<TData> =
  | { readonly ok: true; readonly data: TData }
  | CmsFailure;

/** A stored version snapshot of a document (or of a global). */
export interface CmsVersion {
  readonly id: string;
  readonly parentId: string;
  readonly collection: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly status: DocumentStatus;
  readonly createdAt: string;
}
