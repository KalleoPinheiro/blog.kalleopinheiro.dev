/**
 * Field config types for the config-driven CMS (spec: docs/cms.md). A
 * collection/global declares its shape as a `Field[]`; validation, defaults,
 * localization, REST parsing, and the admin UI are all derived from this
 * single source of truth — the Payload model, without GraphQL.
 */

import type { CmsUser } from "./document.types";

/** Args given to a field-level access function. */
export interface FieldAccessArgs {
  readonly user: CmsUser | null;
  /** The full (raw) document data, when available. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/** Field-level access: sync boolean — hides (read) or rejects (update) the field. */
export type FieldAccess = (args: FieldAccessArgs) => boolean;

/**
 * Custom validator: returns `true` when valid, or the error message.
 * Runs after the built-in type checks, only on defined values.
 */
export type FieldValidate = (
  value: unknown,
  data: Readonly<Record<string, unknown>>,
) => true | string;

/** Admin-UI presentation options (never affect the API contract). */
export interface FieldAdminOptions {
  readonly description?: string;
  readonly placeholder?: string;
  readonly readOnly?: boolean;
  /** Hidden fields are managed by the server and never rendered in forms. */
  readonly hidden?: boolean;
}

interface FieldBase {
  readonly name: string;
  readonly label?: string;
  readonly required?: boolean;
  /** Enforced by the service via a where-equals lookup before every write. */
  readonly unique?: boolean;
  /** Stored per-locale (`{ pt: ..., en: ... }`) when localization is enabled. */
  readonly localized?: boolean;
  readonly defaultValue?: unknown;
  readonly validate?: FieldValidate;
  readonly access?: {
    readonly read?: FieldAccess;
    readonly update?: FieldAccess;
  };
  readonly admin?: FieldAdminOptions;
}

export interface SelectOption {
  readonly label: string;
  readonly value: string;
}

export interface TextField extends FieldBase {
  readonly type: "text";
  readonly minLength?: number;
  readonly maxLength?: number;
}

export interface TextareaField extends FieldBase {
  readonly type: "textarea";
  readonly minLength?: number;
  readonly maxLength?: number;
}

export interface EmailField extends FieldBase {
  readonly type: "email";
}

export interface NumberField extends FieldBase {
  readonly type: "number";
  readonly min?: number;
  readonly max?: number;
}

export interface CheckboxField extends FieldBase {
  readonly type: "checkbox";
}

/** Stored as an ISO-8601 string. */
export interface DateField extends FieldBase {
  readonly type: "date";
}

export interface SelectField extends FieldBase {
  readonly type: "select";
  readonly options: readonly SelectOption[];
  readonly hasMany?: boolean;
}

export interface RadioField extends FieldBase {
  readonly type: "radio";
  readonly options: readonly SelectOption[];
}

/** Stores the related document id (or ids when `hasMany`). */
export interface RelationshipField extends FieldBase {
  readonly type: "relationship";
  readonly relationTo: string;
  readonly hasMany?: boolean;
}

/** Like relationship, but points at an upload-enabled collection. */
export interface UploadField extends FieldBase {
  readonly type: "upload";
  readonly relationTo: string;
}

export interface ArrayField extends FieldBase {
  readonly type: "array";
  readonly fields: readonly Field[];
  readonly minRows?: number;
  readonly maxRows?: number;
}

export interface GroupField extends FieldBase {
  readonly type: "group";
  readonly fields: readonly Field[];
}

export interface BlockConfig {
  readonly slug: string;
  readonly labels?: { readonly singular: string; readonly plural: string };
  readonly fields: readonly Field[];
}

/** Rows of `{ blockType, ...fields }`, each validated by its block config. */
export interface BlocksField extends FieldBase {
  readonly type: "blocks";
  readonly blocks: readonly BlockConfig[];
  readonly minRows?: number;
  readonly maxRows?: number;
}

/** Opaque JSON value (objects/arrays/scalars). */
export interface JsonField extends FieldBase {
  readonly type: "json";
}

/** Rich text stored as an opaque JSON tree (editor-agnostic). */
export interface RichTextField extends FieldBase {
  readonly type: "richText";
}

export type Field =
  | TextField
  | TextareaField
  | EmailField
  | NumberField
  | CheckboxField
  | DateField
  | SelectField
  | RadioField
  | RelationshipField
  | UploadField
  | ArrayField
  | GroupField
  | BlocksField
  | JsonField
  | RichTextField;

export type FieldType = Field["type"];
