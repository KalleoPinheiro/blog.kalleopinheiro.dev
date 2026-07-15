/**
 * Serializable form descriptors for the admin UI. Field configs carry
 * functions (validate/access/hooks) that cannot cross the server→client
 * boundary, so server pages map them to these plain-JSON shapes.
 */

import {
  type CollectionConfig,
  type GlobalConfig,
  type LocalizationConfig,
  resolveUploadOptions,
  resolveVersionOptions,
} from "../domain/collection.types";
import { effectiveFields } from "../domain/effective-fields";
import type { Field, FieldType } from "../domain/field.types";

export interface FormSelectOption {
  readonly label: string;
  readonly value: string;
}

export interface FormBlock {
  readonly slug: string;
  readonly label: string;
  readonly fields: readonly FormField[];
}

export interface FormField {
  readonly name: string;
  readonly type: FieldType;
  readonly label: string;
  readonly required: boolean;
  readonly localized: boolean;
  readonly readOnly: boolean;
  readonly description?: string;
  readonly placeholder?: string;
  readonly options?: readonly FormSelectOption[];
  readonly hasMany?: boolean;
  readonly relationTo?: string;
  readonly fields?: readonly FormField[];
  readonly blocks?: readonly FormBlock[];
}

export interface CollectionFormSchema {
  readonly slug: string;
  readonly labelSingular: string;
  readonly labelPlural: string;
  readonly useAsTitle: string;
  readonly defaultColumns: readonly string[];
  readonly fields: readonly FormField[];
  readonly hasDrafts: boolean;
  readonly isUpload: boolean;
  readonly isAuth: boolean;
  readonly locales: readonly string[];
  readonly defaultLocale?: string;
}

export interface GlobalFormSchema {
  readonly slug: string;
  readonly label: string;
  readonly fields: readonly FormField[];
  readonly locales: readonly string[];
  readonly defaultLocale?: string;
}

function toFormField(field: Field): FormField {
  const base = {
    name: field.name,
    type: field.type,
    label: field.label ?? field.name,
    required: field.required ?? false,
    localized: field.localized ?? false,
    readOnly: field.admin?.readOnly ?? false,
    description: field.admin?.description,
    placeholder: field.admin?.placeholder,
  };
  switch (field.type) {
    case "select":
      return { ...base, options: [...field.options], hasMany: field.hasMany };
    case "radio":
      return { ...base, options: [...field.options] };
    case "relationship":
      return { ...base, relationTo: field.relationTo, hasMany: field.hasMany };
    case "upload":
      return { ...base, relationTo: field.relationTo };
    case "array":
    case "group":
      return { ...base, fields: toFormFields(field.fields) };
    case "blocks":
      return {
        ...base,
        blocks: field.blocks.map((block) => ({
          slug: block.slug,
          label: block.labels?.singular ?? block.slug,
          fields: toFormFields(block.fields),
        })),
      };
    default:
      return base;
  }
}

/** Hidden fields are server-managed and never rendered. */
export function toFormFields(fields: readonly Field[]): readonly FormField[] {
  return fields
    .filter((field) => field.admin?.hidden !== true)
    .map(toFormField);
}

export function toCollectionFormSchema(
  collection: CollectionConfig,
  localization?: LocalizationConfig,
): CollectionFormSchema {
  return {
    slug: collection.slug,
    labelSingular: collection.labels?.singular ?? collection.slug,
    labelPlural: collection.labels?.plural ?? collection.slug,
    useAsTitle: collection.admin?.useAsTitle ?? "id",
    defaultColumns: collection.admin?.defaultColumns ?? [
      collection.admin?.useAsTitle ?? "id",
    ],
    fields: toFormFields(effectiveFields(collection)),
    hasDrafts: resolveVersionOptions(collection.versions)?.drafts ?? false,
    isUpload: resolveUploadOptions(collection.upload) !== null,
    isAuth: Boolean(collection.auth),
    locales: localization?.locales ?? [],
    defaultLocale: localization?.defaultLocale,
  };
}

export function toGlobalFormSchema(
  global: GlobalConfig,
  localization?: LocalizationConfig,
): GlobalFormSchema {
  return {
    slug: global.slug,
    label: global.label ?? global.slug,
    fields: toFormFields(global.fields),
    locales: localization?.locales ?? [],
    defaultLocale: localization?.defaultLocale,
  };
}
