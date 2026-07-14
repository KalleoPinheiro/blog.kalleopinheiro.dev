/**
 * Collection, Global, and top-level CMS config contracts (the Payload model).
 * Everything the CMS does — validation, REST API, access control, hooks,
 * versions, localization, auth, uploads, admin UI — derives from this config.
 */

import type { CmsDocument, CmsUser } from "./document.types";
import type { Field } from "./field.types";
import type { Where } from "./where.types";

export type CollectionOperation = "create" | "read" | "update" | "delete";

export interface AccessArgs {
  readonly user: CmsUser | null;
  /** Target document id (read-by-id, update, delete). */
  readonly id?: string;
  /** Incoming data (create, update). */
  readonly data?: Readonly<Record<string, unknown>>;
}

/**
 * Access function: `true` allows, `false` denies, and a `Where` allows but
 * constrains reads to matching documents (row-level access, Payload-style).
 */
export type Access = (
  args: AccessArgs,
) => boolean | Where | Promise<boolean | Where>;

export interface CollectionAccess {
  readonly create?: Access;
  readonly read?: Access;
  readonly update?: Access;
  readonly delete?: Access;
}

export interface HookArgs {
  readonly collection: string;
  readonly operation: CollectionOperation;
  readonly user: CmsUser | null;
  /** Incoming (mutable-by-return) data for write hooks. */
  readonly data?: Readonly<Record<string, unknown>>;
  /** The stored document before the write (update/delete). */
  readonly originalDoc?: CmsDocument;
  /** The resulting document (afterChange/afterRead/afterDelete). */
  readonly doc?: CmsDocument;
}

/** Write hooks may return replacement data; read hooks a replacement doc. */
export type BeforeValidateHook = (
  args: HookArgs,
) =>
  | Record<string, unknown>
  | undefined
  | Promise<Record<string, unknown> | undefined>;
export type BeforeChangeHook = BeforeValidateHook;
export type AfterChangeHook = (args: HookArgs) => void | Promise<void>;
export type AfterReadHook = (
  args: HookArgs,
) => CmsDocument | undefined | Promise<CmsDocument | undefined>;
export type BeforeDeleteHook = (args: HookArgs) => void | Promise<void>;
export type AfterDeleteHook = (args: HookArgs) => void | Promise<void>;
export type AfterLoginHook = (args: {
  readonly collection: string;
  readonly user: CmsUser;
}) => void | Promise<void>;

export interface CollectionHooks {
  readonly beforeValidate?: readonly BeforeValidateHook[];
  readonly beforeChange?: readonly BeforeChangeHook[];
  readonly afterChange?: readonly AfterChangeHook[];
  readonly afterRead?: readonly AfterReadHook[];
  readonly beforeDelete?: readonly BeforeDeleteHook[];
  readonly afterDelete?: readonly AfterDeleteHook[];
  readonly afterLogin?: readonly AfterLoginHook[];
}

export interface AuthOptions {
  /** Session lifetime in seconds (default 7200). */
  readonly tokenExpiration?: number;
  /** Failed logins before lockout (default 5; 0 disables lockout). */
  readonly maxLoginAttempts?: number;
  /** Lockout duration in ms (default 10 minutes). */
  readonly lockTime?: number;
  /** Adds an `apiKey` field usable as `Authorization: <slug> API-Key <key>`. */
  readonly useAPIKey?: boolean;
}

export interface UploadOptions {
  /** Directory under `public/` where files land (default `media`). */
  readonly staticDir?: string;
  /** Allowed mime types (prefix match, e.g. "image/"). Empty = any. */
  readonly mimeTypes?: readonly string[];
  /** Max file size in bytes (default 5 MB). */
  readonly maxFileSize?: number;
}

export interface VersionOptions {
  /** Enables the draft/published workflow (`_status` + draft reads). */
  readonly drafts?: boolean;
  /** Oldest versions are pruned beyond this count (default 25). */
  readonly maxPerDoc?: number;
}

export interface CollectionAdminOptions {
  /** Field shown as the document title in lists (default "id"). */
  readonly useAsTitle?: string;
  readonly defaultColumns?: readonly string[];
  readonly group?: string;
  readonly hidden?: boolean;
}

export interface CollectionConfig {
  readonly slug: string;
  readonly labels?: { readonly singular: string; readonly plural: string };
  readonly fields: readonly Field[];
  readonly access?: CollectionAccess;
  readonly hooks?: CollectionHooks;
  readonly admin?: CollectionAdminOptions;
  readonly auth?: boolean | AuthOptions;
  readonly upload?: boolean | UploadOptions;
  readonly versions?: boolean | VersionOptions;
  /** Default sort for find() (e.g. "-createdAt"). */
  readonly defaultSort?: string;
}

export interface GlobalConfig {
  readonly slug: string;
  readonly label?: string;
  readonly fields: readonly Field[];
  readonly access?: {
    readonly read?: Access;
    readonly update?: Access;
  };
  readonly hooks?: Pick<
    CollectionHooks,
    "beforeValidate" | "beforeChange" | "afterChange" | "afterRead"
  >;
}

export interface LocalizationConfig {
  readonly locales: readonly string[];
  readonly defaultLocale: string;
  /** Fall back to the default locale when a translation is missing. */
  readonly fallback?: boolean;
}

export interface CmsConfig {
  readonly collections: readonly CollectionConfig[];
  readonly globals?: readonly GlobalConfig[];
  readonly localization?: LocalizationConfig;
}

/** Normalized auth options for an auth-enabled collection. */
export interface ResolvedAuthOptions {
  readonly tokenExpiration: number;
  readonly maxLoginAttempts: number;
  readonly lockTime: number;
  readonly useAPIKey: boolean;
}

/** Normalized upload options for an upload-enabled collection. */
export interface ResolvedUploadOptions {
  readonly staticDir: string;
  readonly mimeTypes: readonly string[];
  readonly maxFileSize: number;
}

/** Normalized version options. */
export interface ResolvedVersionOptions {
  readonly drafts: boolean;
  readonly maxPerDoc: number;
}

export function resolveAuthOptions(
  auth: CollectionConfig["auth"],
): ResolvedAuthOptions | null {
  if (!auth) {
    return null;
  }
  const options = auth === true ? {} : auth;
  return {
    tokenExpiration: options.tokenExpiration ?? 7200,
    maxLoginAttempts: options.maxLoginAttempts ?? 5,
    lockTime: options.lockTime ?? 10 * 60 * 1000,
    useAPIKey: options.useAPIKey ?? false,
  };
}

export function resolveUploadOptions(
  upload: CollectionConfig["upload"],
): ResolvedUploadOptions | null {
  if (!upload) {
    return null;
  }
  const options = upload === true ? {} : upload;
  return {
    staticDir: options.staticDir ?? "media",
    mimeTypes: options.mimeTypes ?? [],
    maxFileSize: options.maxFileSize ?? 5 * 1024 * 1024,
  };
}

export function resolveVersionOptions(
  versions: CollectionConfig["versions"],
): ResolvedVersionOptions | null {
  if (!versions) {
    return null;
  }
  const options = versions === true ? {} : versions;
  return {
    drafts: options.drafts ?? false,
    maxPerDoc: options.maxPerDoc ?? 25,
  };
}
