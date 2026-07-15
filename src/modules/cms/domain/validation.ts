/**
 * Config-driven document validation (pure, no I/O). Operates on the *flat*
 * data shape (a single locale) — the service localizes writes afterwards.
 */

import type { ValidationIssue } from "./document.types";
import type { BlockConfig, Field } from "./field.types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/** Drops keys that no field declares (recursively) — unknown input never lands. */
export function sanitizeData(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    if (!(field.name in data)) {
      continue;
    }
    const value = data[field.name];
    if (field.type === "group" && isPlainObject(value)) {
      result[field.name] = sanitizeData(field.fields, value);
      continue;
    }
    if (field.type === "array" && Array.isArray(value)) {
      result[field.name] = value.map((row) =>
        isPlainObject(row) ? sanitizeData(field.fields, row) : row,
      );
      continue;
    }
    if (field.type === "blocks" && Array.isArray(value)) {
      result[field.name] = value.map((row) =>
        sanitizeBlockRow(field.blocks, row),
      );
      continue;
    }
    result[field.name] = value;
  }
  return result;
}

function sanitizeBlockRow(
  blocks: readonly BlockConfig[],
  row: unknown,
): unknown {
  if (!isPlainObject(row) || typeof row.blockType !== "string") {
    return row;
  }
  const block = blocks.find((candidate) => candidate.slug === row.blockType);
  if (!block) {
    return row;
  }
  return { blockType: row.blockType, ...sanitizeData(block.fields, row) };
}

/** Fills missing values from `defaultValue` (recursing into groups). */
export function applyDefaults(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...data };
  for (const field of fields) {
    if (field.type === "group") {
      const current = isPlainObject(result[field.name])
        ? result[field.name]
        : {};
      result[field.name] = applyDefaults(
        field.fields,
        current as Record<string, unknown>,
      );
      continue;
    }
    if (result[field.name] === undefined && field.defaultValue !== undefined) {
      result[field.name] =
        typeof field.defaultValue === "function"
          ? (field.defaultValue as () => unknown)()
          : field.defaultValue;
    }
  }
  return result;
}

interface ValidateContext {
  readonly path: string;
  readonly issues: ValidationIssue[];
  readonly rootData: Readonly<Record<string, unknown>>;
}

function pushIssue(
  context: ValidateContext,
  name: string,
  message: string,
): void {
  const path = context.path === "" ? name : `${context.path}.${name}`;
  context.issues.push({ path, message });
}

/**
 * Validates `data` against the field config. Returns the list of issues —
 * empty means valid. `partial` skips required checks for absent fields
 * (update semantics).
 */
export function validateFields(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
  options: { readonly partial?: boolean } = {},
): readonly ValidationIssue[] {
  const context: ValidateContext = { path: "", issues: [], rootData: data };
  validateLevel(fields, data, context, options.partial ?? false);
  return context.issues;
}

function validateLevel(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
  context: ValidateContext,
  partial: boolean,
): void {
  for (const field of fields) {
    const value = data[field.name];
    if (isEmpty(value)) {
      const skipRequired = partial && !(field.name in data);
      if (field.required && !skipRequired) {
        pushIssue(context, field.name, "Campo obrigatório");
      }
      continue;
    }
    validateValue(field, value, context);
  }
}

function validateValue(
  field: Field,
  value: unknown,
  context: ValidateContext,
): void {
  const before = context.issues.length;
  validateByType(field, value, context);
  const typeValid = context.issues.length === before;
  if (typeValid && field.validate) {
    const result = field.validate(value, context.rootData);
    if (result !== true) {
      pushIssue(context, field.name, result);
    }
  }
}

function validateByType(
  field: Field,
  value: unknown,
  context: ValidateContext,
): void {
  switch (field.type) {
    case "text":
    case "textarea":
      validateText(field, value, context);
      return;
    case "email":
      if (typeof value !== "string" || !EMAIL_PATTERN.test(value)) {
        pushIssue(context, field.name, "E-mail inválido");
      }
      return;
    case "number":
      validateNumber(field, value, context);
      return;
    case "checkbox":
      if (typeof value !== "boolean") {
        pushIssue(context, field.name, "Deve ser um booleano");
      }
      return;
    case "date":
      if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
        pushIssue(context, field.name, "Data inválida (use ISO-8601)");
      }
      return;
    case "select":
      validateSelect(field, value, context);
      return;
    case "radio":
      validateOption(field.name, field.options, value, context);
      return;
    case "relationship":
      validateRelationship(field.name, value, Boolean(field.hasMany), context);
      return;
    case "upload":
      validateRelationship(field.name, value, false, context);
      return;
    case "array":
      validateArray(field, value, context);
      return;
    case "group":
      validateGroup(field, value, context);
      return;
    case "blocks":
      validateBlocks(field, value, context);
      return;
    case "json":
    case "richText":
      return;
  }
}

function validateText(
  field: Extract<Field, { type: "text" | "textarea" }>,
  value: unknown,
  context: ValidateContext,
): void {
  if (typeof value !== "string") {
    pushIssue(context, field.name, "Deve ser um texto");
    return;
  }
  if (field.minLength !== undefined && value.length < field.minLength) {
    pushIssue(context, field.name, `Mínimo de ${field.minLength} caracteres`);
  }
  if (field.maxLength !== undefined && value.length > field.maxLength) {
    pushIssue(context, field.name, `Máximo de ${field.maxLength} caracteres`);
  }
}

function validateNumber(
  field: Extract<Field, { type: "number" }>,
  value: unknown,
  context: ValidateContext,
): void {
  if (typeof value !== "number" || Number.isNaN(value)) {
    pushIssue(context, field.name, "Deve ser um número");
    return;
  }
  if (field.min !== undefined && value < field.min) {
    pushIssue(context, field.name, `Mínimo: ${field.min}`);
  }
  if (field.max !== undefined && value > field.max) {
    pushIssue(context, field.name, `Máximo: ${field.max}`);
  }
}

function validateOption(
  name: string,
  options: readonly { readonly value: string }[],
  value: unknown,
  context: ValidateContext,
): void {
  const allowed = options.map((option) => option.value);
  if (typeof value !== "string" || !allowed.includes(value)) {
    pushIssue(
      context,
      name,
      `Valor inválido (esperado: ${allowed.join(", ")})`,
    );
  }
}

function validateSelect(
  field: Extract<Field, { type: "select" }>,
  value: unknown,
  context: ValidateContext,
): void {
  if (field.hasMany) {
    if (!Array.isArray(value)) {
      pushIssue(context, field.name, "Deve ser uma lista de opções");
      return;
    }
    for (const item of value) {
      validateOption(field.name, field.options, item, context);
    }
    return;
  }
  validateOption(field.name, field.options, value, context);
}

function validateRelationship(
  name: string,
  value: unknown,
  hasMany: boolean,
  context: ValidateContext,
): void {
  if (hasMany) {
    if (
      !Array.isArray(value) ||
      value.some((item) => typeof item !== "string")
    ) {
      pushIssue(context, name, "Deve ser uma lista de ids");
    }
    return;
  }
  if (typeof value !== "string") {
    pushIssue(context, name, "Deve ser o id do documento relacionado");
  }
}

function validateArray(
  field: Extract<Field, { type: "array" }>,
  value: unknown,
  context: ValidateContext,
): void {
  if (!Array.isArray(value)) {
    pushIssue(context, field.name, "Deve ser uma lista");
    return;
  }
  if (field.minRows !== undefined && value.length < field.minRows) {
    pushIssue(context, field.name, `Mínimo de ${field.minRows} itens`);
  }
  if (field.maxRows !== undefined && value.length > field.maxRows) {
    pushIssue(context, field.name, `Máximo de ${field.maxRows} itens`);
  }
  value.forEach((row, index) => {
    if (!isPlainObject(row)) {
      pushIssue(context, `${field.name}.${index}`, "Item inválido");
      return;
    }
    const child: ValidateContext = {
      path: joinPath(context.path, `${field.name}.${index}`),
      issues: context.issues,
      rootData: context.rootData,
    };
    validateLevel(field.fields, row, child, false);
  });
}

function validateGroup(
  field: Extract<Field, { type: "group" }>,
  value: unknown,
  context: ValidateContext,
): void {
  if (!isPlainObject(value)) {
    pushIssue(context, field.name, "Deve ser um objeto");
    return;
  }
  const child: ValidateContext = {
    path: joinPath(context.path, field.name),
    issues: context.issues,
    rootData: context.rootData,
  };
  validateLevel(field.fields, value, child, false);
}

function validateBlocks(
  field: Extract<Field, { type: "blocks" }>,
  value: unknown,
  context: ValidateContext,
): void {
  if (!Array.isArray(value)) {
    pushIssue(context, field.name, "Deve ser uma lista de blocos");
    return;
  }
  if (field.minRows !== undefined && value.length < field.minRows) {
    pushIssue(context, field.name, `Mínimo de ${field.minRows} blocos`);
  }
  if (field.maxRows !== undefined && value.length > field.maxRows) {
    pushIssue(context, field.name, `Máximo de ${field.maxRows} blocos`);
  }
  value.forEach((row, index) => {
    const rowPath = `${field.name}.${index}`;
    if (!isPlainObject(row) || typeof row.blockType !== "string") {
      pushIssue(context, rowPath, "Bloco sem blockType");
      return;
    }
    const block = field.blocks.find(
      (candidate) => candidate.slug === row.blockType,
    );
    if (!block) {
      pushIssue(context, rowPath, `blockType desconhecido: ${row.blockType}`);
      return;
    }
    const child: ValidateContext = {
      path: joinPath(context.path, rowPath),
      issues: context.issues,
      rootData: context.rootData,
    };
    validateLevel(block.fields, row, child, false);
  });
}

function joinPath(parent: string, child: string): string {
  return parent === "" ? child : `${parent}.${child}`;
}
