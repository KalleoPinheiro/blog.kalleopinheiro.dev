/**
 * Effective field set of a collection: the configured fields plus the fields
 * implied by `auth: true` (email/apiKey) and `upload: true` (file metadata).
 * Pure config normalization — the single list every pipeline step runs on.
 */

import type { CollectionConfig } from "./collection.types";
import { resolveAuthOptions, resolveUploadOptions } from "./collection.types";
import type { CmsUser } from "./document.types";
import type { Field } from "./field.types";

/** Server-managed keys of auth collections, never exposed on reads. */
export const AUTH_INTERNAL_KEYS = [
  "hash",
  "loginAttempts",
  "lockUntil",
] as const;

/** File-metadata keys of upload collections, set only by the server. */
export const UPLOAD_META_KEYS = [
  "filename",
  "mimeType",
  "filesize",
  "url",
] as const;

const AUTH_FIELDS: readonly Field[] = [
  { name: "email", type: "email", required: true, unique: true },
];

const API_KEY_FIELD: Field = {
  name: "apiKey",
  type: "text",
  admin: { readOnly: true },
};

const UPLOAD_FIELDS: readonly Field[] = [
  { name: "filename", type: "text", admin: { readOnly: true } },
  { name: "mimeType", type: "text", admin: { readOnly: true } },
  { name: "filesize", type: "number", admin: { readOnly: true } },
  { name: "url", type: "text", admin: { readOnly: true } },
];

/** The configured fields plus auth/upload implicit fields. */
export function effectiveFields(
  collection: CollectionConfig,
): readonly Field[] {
  const fields: Field[] = [];
  const auth = resolveAuthOptions(collection.auth);
  if (auth) {
    fields.push(...AUTH_FIELDS);
    if (auth.useAPIKey) {
      fields.push(API_KEY_FIELD);
    }
  }
  if (resolveUploadOptions(collection.upload)) {
    fields.push(...UPLOAD_FIELDS);
  }
  const implicitNames = new Set(fields.map((field) => field.name));
  for (const field of collection.fields) {
    if (!implicitNames.has(field.name)) {
      fields.push(field);
    }
  }
  return fields;
}

/**
 * Strips values the actor may not read: field-level `access.read` and, on auth
 * collections, the server-managed keys (`hash`, …). The `apiKey` is visible
 * only to the account itself or the blog admin.
 */
export function applyFieldReadAccess(
  collection: CollectionConfig,
  fields: readonly Field[],
  doc: Readonly<Record<string, unknown>>,
  user: CmsUser | null,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...doc };
  if (collection.auth) {
    for (const key of AUTH_INTERNAL_KEYS) {
      delete result[key];
    }
    delete result.password;
    const isSelf = user !== null && user.id === doc.id;
    const isAdmin = user?.collection === "_admin";
    if (!isSelf && !isAdmin) {
      delete result.apiKey;
    }
  }
  for (const field of fields) {
    const canRead = field.access?.read;
    if (canRead && !canRead({ user, data: doc })) {
      delete result[field.name];
    }
  }
  return result;
}

/**
 * Drops incoming values the actor may not write: field-level `access.update`
 * denials are stripped silently (the Payload behavior), and upload metadata is
 * always server-managed.
 */
export function applyFieldUpdateAccess(
  collection: CollectionConfig,
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
  user: CmsUser | null,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...data };
  if (resolveUploadOptions(collection.upload)) {
    for (const key of UPLOAD_META_KEYS) {
      delete result[key];
    }
  }
  if (collection.auth) {
    delete result.apiKey;
  }
  for (const field of fields) {
    const canUpdate = field.access?.update;
    if (canUpdate && !canUpdate({ user, data })) {
      delete result[field.name];
    }
  }
  return result;
}
