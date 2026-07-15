/**
 * Localization (pure): localized fields are stored as per-locale maps
 * (`{ pt: "...", en: "..." }`) — the config says which fields are localized,
 * so no marker is needed in the data (the Payload storage model).
 */

import type { LocalizationConfig } from "./collection.types";
import type { Field } from "./field.types";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Resolves the requested locale, falling back to the default when unknown. */
export function resolveLocale(
  localization: LocalizationConfig,
  requested: string | undefined,
): string {
  if (requested !== undefined && localization.locales.includes(requested)) {
    return requested;
  }
  return localization.defaultLocale;
}

/**
 * Flattens stored data to a single locale. `locale === "all"` returns the
 * stored per-locale maps untouched. Missing translations fall back to the
 * default locale when `fallback` is enabled (the default).
 */
export function localizeRead(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
  localization: LocalizationConfig,
  locale: string,
): Record<string, unknown> {
  if (locale === "all") {
    return { ...data };
  }
  const fallback = localization.fallback ?? true;
  const result: Record<string, unknown> = { ...data };
  for (const field of fields) {
    const value = result[field.name];
    if (field.localized) {
      if (!isPlainObject(value)) {
        continue;
      }
      const translated = value[locale];
      result[field.name] =
        translated === undefined && fallback
          ? value[localization.defaultLocale]
          : translated;
      continue;
    }
    if (field.type === "group" && isPlainObject(value)) {
      result[field.name] = localizeRead(
        field.fields,
        value,
        localization,
        locale,
      );
      continue;
    }
    if (field.type === "array" && Array.isArray(value)) {
      result[field.name] = value.map((row) =>
        isPlainObject(row)
          ? localizeRead(field.fields, row, localization, locale)
          : row,
      );
    }
  }
  return result;
}

/**
 * Merges flat (single-locale) incoming data over the stored shape: localized
 * fields keep their other locales and get `{ ...stored, [locale]: value }`.
 */
export function localizeWrite(
  fields: readonly Field[],
  incoming: Readonly<Record<string, unknown>>,
  stored: Readonly<Record<string, unknown>>,
  localization: LocalizationConfig,
  locale: string,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...incoming };
  for (const field of fields) {
    if (!(field.name in incoming)) {
      continue;
    }
    const value = incoming[field.name];
    const previous = stored[field.name];
    if (field.localized) {
      const existing = isPlainObject(previous) ? previous : {};
      result[field.name] = { ...existing, [locale]: value };
      continue;
    }
    if (field.type === "group" && isPlainObject(value)) {
      result[field.name] = localizeWrite(
        field.fields,
        value,
        isPlainObject(previous) ? previous : {},
        localization,
        locale,
      );
    }
  }
  return result;
}
