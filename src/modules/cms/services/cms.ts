/**
 * The CMS Local API (the Payload model, without GraphQL): every operation runs
 * the config-driven pipeline — access control → sanitize/field-access →
 * beforeValidate → defaults → validate → unique → beforeChange → write
 * (+ version snapshot) → afterChange → read-shaping (field read access,
 * afterRead hooks, localization, relationship population).
 *
 * Expected failures are result values (never thrown), mirroring the curation
 * module's discipline; controllers map them to HTTP statuses.
 */

import { hashPassword } from "@/modules/auth/services/password";
import {
  type CmsTransactionRunner,
  withCmsTransaction,
} from "../data/cms.transaction";
import type { CmsDocumentRepository } from "../data/document.repository";
import { getCmsDocumentRepository } from "../data/document.repository";
import type { CmsGlobalRepository } from "../data/global.repository";
import { getCmsGlobalRepository } from "../data/global.repository";
import type { StoredCmsDocument } from "../data/stored.types";
import type { CmsVersionRepository } from "../data/version.repository";
import { getCmsVersionRepository } from "../data/version.repository";
import {
  type CmsConfig,
  type CollectionConfig,
  type CollectionOperation,
  type GlobalConfig,
  type LocalizationConfig,
  resolveUploadOptions,
  resolveVersionOptions,
} from "../domain/collection.types";
import type {
  CmsDocument,
  CmsFailure,
  CmsResult,
  CmsUser,
  CmsVersion,
  DocumentStatus,
  FindQuery,
  PaginatedDocs,
  ReadOptions,
  ValidationIssue,
} from "../domain/document.types";
import {
  applyFieldReadAccess,
  applyFieldUpdateAccess,
  effectiveFields,
} from "../domain/effective-fields";
import type { Field } from "../domain/field.types";
import { localizeRead, localizeWrite, resolveLocale } from "../domain/locale";
import { DEFAULT_PAGE_LIMIT, paginateDocs, sortDocs } from "../domain/query";
import {
  applyDefaults,
  sanitizeData,
  validateFields,
} from "../domain/validation";
import { combineWhere, matchesWhere } from "../domain/where";
import type { Where } from "../domain/where.types";
import { evaluateAccess } from "./access";
import {
  dedupeFilename,
  type FileStorage,
  getFileStorage,
  sanitizeFilename,
} from "./storage";

const MIN_PASSWORD_LENGTH = 8;
const DEFAULT_DEPTH = 1;

/** A file arriving through the REST layer (multipart) for upload collections. */
export interface IncomingFile {
  readonly filename: string;
  readonly mimeType: string;
  readonly size: number;
  readonly buffer: Uint8Array;
}

interface BaseArgs {
  readonly collection: string;
  readonly user?: CmsUser | null;
  /** Server-side trust switch (seeds, server pages): skips access control. */
  readonly overrideAccess?: boolean;
}

export interface FindArgs extends BaseArgs, FindQuery {}
export interface FindByIdArgs extends BaseArgs, ReadOptions {
  readonly id: string;
}
export interface CreateArgs extends BaseArgs {
  readonly data: Readonly<Record<string, unknown>>;
  readonly locale?: string;
  readonly draft?: boolean;
  readonly depth?: number;
  readonly file?: IncomingFile;
}
export interface UpdateArgs extends CreateArgs {
  readonly id: string;
}
export interface DeleteArgs extends BaseArgs {
  readonly id: string;
}
export interface CountArgs extends BaseArgs {
  readonly where?: Where;
}
export interface VersionsArgs extends BaseArgs {
  readonly id: string;
}
export interface RestoreVersionArgs extends BaseArgs {
  readonly versionId: string;
}
export interface GlobalArgs {
  readonly slug: string;
  readonly user?: CmsUser | null;
  readonly overrideAccess?: boolean;
  readonly locale?: string;
  readonly depth?: number;
}
export interface UpdateGlobalArgs extends GlobalArgs {
  readonly data: Readonly<Record<string, unknown>>;
}

export interface CmsDeps {
  readonly documents: CmsDocumentRepository;
  readonly versions: CmsVersionRepository;
  readonly globals: CmsGlobalRepository;
  readonly storage: FileStorage;
  readonly transaction: CmsTransactionRunner;
}

export interface Cms {
  readonly config: CmsConfig;
  collection(slug: string): CollectionConfig | undefined;
  global(slug: string): GlobalConfig | undefined;
  find(args: FindArgs): Promise<CmsResult<PaginatedDocs>>;
  findById(args: FindByIdArgs): Promise<CmsResult<CmsDocument>>;
  create(args: CreateArgs): Promise<CmsResult<CmsDocument>>;
  update(args: UpdateArgs): Promise<CmsResult<CmsDocument>>;
  delete(args: DeleteArgs): Promise<CmsResult<CmsDocument>>;
  count(args: CountArgs): Promise<CmsResult<{ totalDocs: number }>>;
  findVersions(args: VersionsArgs): Promise<CmsResult<readonly CmsVersion[]>>;
  restoreVersion(args: RestoreVersionArgs): Promise<CmsResult<CmsDocument>>;
  findGlobal(args: GlobalArgs): Promise<CmsResult<CmsDocument>>;
  updateGlobal(args: UpdateGlobalArgs): Promise<CmsResult<CmsDocument>>;
}

const forbidden: CmsFailure = { ok: false, reason: "forbidden" };
const notFound: CmsFailure = { ok: false, reason: "not_found" };

function invalid(issues: readonly ValidationIssue[]): CmsFailure {
  return { ok: false, reason: "invalid", issues };
}

/** Builds a Cms instance over the config (adapters resolved lazily by mode). */
export function createCms(config: CmsConfig, deps?: Partial<CmsDeps>): Cms {
  const documents = deps?.documents ?? getCmsDocumentRepository();
  const versions = deps?.versions ?? getCmsVersionRepository();
  const globals = deps?.globals ?? getCmsGlobalRepository();
  const storage = deps?.storage ?? getFileStorage();
  const transaction = deps?.transaction ?? withCmsTransaction;
  const localization = config.localization;

  function collection(slug: string): CollectionConfig | undefined {
    return config.collections.find((candidate) => candidate.slug === slug);
  }

  function global(slug: string): GlobalConfig | undefined {
    return config.globals?.find((candidate) => candidate.slug === slug);
  }

  function readLocale(requested: string | undefined): string | undefined {
    if (!localization) {
      return undefined;
    }
    if (requested === "all") {
      return "all";
    }
    return resolveLocale(localization, requested);
  }

  function flatten(
    fields: readonly Field[],
    data: Readonly<Record<string, unknown>>,
    locale: string | undefined,
    fallbackLocalization: LocalizationConfig | undefined = localization,
  ): Record<string, unknown> {
    if (!fallbackLocalization || locale === undefined) {
      return { ...data };
    }
    return localizeRead(fields, data, fallbackLocalization, locale);
  }

  /** The queryable/readable view of a stored document (one locale). */
  function flatView(
    col: CollectionConfig,
    fields: readonly Field[],
    stored: StoredCmsDocument,
    locale: string | undefined,
  ): CmsDocument {
    const doc: Record<string, unknown> = {
      ...flatten(fields, stored.data, locale),
      id: stored.id,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
    };
    if (
      resolveVersionOptions(col.versions)?.drafts &&
      doc._status === undefined
    ) {
      doc._status = "published";
    }
    return doc as CmsDocument;
  }

  interface ShapeArgs {
    readonly user: CmsUser | null;
    readonly locale: string | undefined;
    readonly depth: number;
    readonly overrideAccess: boolean;
  }

  /** Read-shapes a flat view: field read access, afterRead hooks, populate. */
  async function shapeDoc(
    col: CollectionConfig,
    fields: readonly Field[],
    view: CmsDocument,
    args: ShapeArgs,
  ): Promise<CmsDocument> {
    let doc = applyFieldReadAccess(col, fields, view, args.user) as CmsDocument;
    for (const hook of col.hooks?.afterRead ?? []) {
      const replaced = await hook({
        collection: col.slug,
        operation: "read",
        user: args.user,
        doc,
      });
      doc = (replaced ?? doc) as CmsDocument;
    }
    if (args.depth > 0) {
      doc = (await populateFields(fields, doc, args)) as CmsDocument;
    }
    return doc;
  }

  async function populateFields(
    fields: readonly Field[],
    data: Readonly<Record<string, unknown>>,
    args: ShapeArgs,
  ): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = { ...data };
    for (const field of fields) {
      const value = result[field.name];
      if (value === undefined || value === null) {
        continue;
      }
      if (field.type === "relationship" || field.type === "upload") {
        result[field.name] = await populateRelation(
          field.relationTo,
          value,
          field.type === "relationship" && field.hasMany === true,
          args,
        );
        continue;
      }
      if (field.type === "group" && isPlainObject(value)) {
        result[field.name] = await populateFields(field.fields, value, args);
        continue;
      }
      if (field.type === "array" && Array.isArray(value)) {
        result[field.name] = await Promise.all(
          value.map((row) =>
            isPlainObject(row) ? populateFields(field.fields, row, args) : row,
          ),
        );
        continue;
      }
      if (field.type === "blocks" && Array.isArray(value)) {
        result[field.name] = await Promise.all(
          value.map(async (row) => {
            if (!isPlainObject(row) || typeof row.blockType !== "string") {
              return row;
            }
            const block = field.blocks.find(
              (candidate) => candidate.slug === row.blockType,
            );
            return block ? populateFields(block.fields, row, args) : row;
          }),
        );
      }
    }
    return result;
  }

  async function populateRelation(
    relationTo: string,
    value: unknown,
    hasMany: boolean,
    args: ShapeArgs,
  ): Promise<unknown> {
    const resolveOne = async (id: unknown): Promise<unknown> => {
      if (typeof id !== "string") {
        return id;
      }
      const related = await findById({
        collection: relationTo,
        id,
        user: args.user,
        overrideAccess: args.overrideAccess,
        locale: args.locale,
        depth: args.depth - 1,
      });
      return related.ok ? related.data : id;
    };
    if (hasMany && Array.isArray(value)) {
      return Promise.all(value.map(resolveOne));
    }
    return resolveOne(value);
  }

  /** Latest draft snapshot when newer than the published doc (draft reads). */
  async function draftView(
    col: CollectionConfig,
    stored: StoredCmsDocument,
  ): Promise<StoredCmsDocument> {
    if (!resolveVersionOptions(col.versions)?.drafts) {
      return stored;
    }
    const all = await versions.listByParent(col.slug, stored.id);
    const latestDraft = all.find((version) => version.status === "draft");
    // Ties (same millisecond) favor the draft: it was written after the doc.
    if (!latestDraft || latestDraft.createdAt < stored.updatedAt) {
      return stored;
    }
    return {
      ...stored,
      data: { ...latestDraft.data, _status: "draft" },
      updatedAt: latestDraft.createdAt,
    };
  }

  interface WritePrep {
    readonly data: Record<string, unknown>;
    readonly issues: readonly ValidationIssue[];
  }

  /** Shared sanitize → field-access → beforeValidate → defaults steps. */
  async function prepareIncoming(
    col: CollectionConfig,
    fields: readonly Field[],
    rawData: Readonly<Record<string, unknown>>,
    operation: CollectionOperation,
    user: CmsUser | null,
    originalDoc?: CmsDocument,
  ): Promise<Record<string, unknown>> {
    let data = sanitizeData(fields, rawData);
    data = applyFieldUpdateAccess(col, fields, data, user);
    for (const hook of col.hooks?.beforeValidate ?? []) {
      const replaced = await hook({
        collection: col.slug,
        operation,
        user,
        data,
        originalDoc,
      });
      data = replaced ? { ...replaced } : data;
    }
    return data;
  }

  /** Unique-field enforcement via lookup on the flat view (docs/cms.md §2). */
  async function uniqueIssues(
    col: CollectionConfig,
    fields: readonly Field[],
    data: Readonly<Record<string, unknown>>,
    locale: string | undefined,
    excludeId?: string,
  ): Promise<readonly ValidationIssue[]> {
    const uniqueFields = fields.filter(
      (field) => field.unique && data[field.name] !== undefined,
    );
    if (uniqueFields.length === 0) {
      return [];
    }
    const issues: ValidationIssue[] = [];
    const stored = await documents.list(col.slug);
    for (const field of uniqueFields) {
      const conflict = stored.some((candidate) => {
        if (candidate.id === excludeId) {
          return false;
        }
        const view = flatten(fields, candidate.data, locale);
        return view[field.name] === data[field.name];
      });
      if (conflict) {
        issues.push({
          path: field.name,
          message: "Valor já em uso (campo único)",
        });
      }
    }
    return issues;
  }

  async function runBeforeChange(
    col: CollectionConfig,
    data: Record<string, unknown>,
    operation: CollectionOperation,
    user: CmsUser | null,
    originalDoc?: CmsDocument,
  ): Promise<Record<string, unknown>> {
    let result = data;
    for (const hook of col.hooks?.beforeChange ?? []) {
      const replaced = await hook({
        collection: col.slug,
        operation,
        user,
        data: result,
        originalDoc,
      });
      result = replaced ? { ...replaced } : result;
    }
    return result;
  }

  async function runAfterChange(
    col: CollectionConfig,
    doc: CmsDocument,
    operation: CollectionOperation,
    user: CmsUser | null,
    originalDoc?: CmsDocument,
  ): Promise<void> {
    for (const hook of col.hooks?.afterChange ?? []) {
      await hook({ collection: col.slug, operation, user, doc, originalDoc });
    }
  }

  /** Auth-collection password intake: validates and hashes into `hash`. */
  function applyPassword(
    col: CollectionConfig,
    rawData: Readonly<Record<string, unknown>>,
    data: Record<string, unknown>,
    isCreate: boolean,
  ): WritePrep {
    if (!col.auth) {
      return { data, issues: [] };
    }
    const password = rawData.password;
    delete data.password;
    if (password === undefined) {
      return isCreate
        ? { data, issues: [{ path: "password", message: "Campo obrigatório" }] }
        : { data, issues: [] };
    }
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return {
        data,
        issues: [
          {
            path: "password",
            message: `Mínimo de ${MIN_PASSWORD_LENGTH} caracteres`,
          },
        ],
      };
    }
    return { data: { ...data, hash: hashPassword(password) }, issues: [] };
  }

  /** Upload intake: validates the file and persists it via the storage port. */
  async function applyFile(
    col: CollectionConfig,
    data: Record<string, unknown>,
    file: IncomingFile | undefined,
    isCreate: boolean,
  ): Promise<WritePrep & { readonly previousFilename?: string }> {
    const options = resolveUploadOptions(col.upload);
    if (!options) {
      return { data, issues: [] };
    }
    if (!file) {
      return isCreate
        ? { data, issues: [{ path: "file", message: "Arquivo obrigatório" }] }
        : { data, issues: [] };
    }
    const allowedMime =
      options.mimeTypes.length === 0 ||
      options.mimeTypes.some((prefix) => file.mimeType.startsWith(prefix));
    if (!allowedMime) {
      return {
        data,
        issues: [
          { path: "file", message: `Tipo não permitido: ${file.mimeType}` },
        ],
      };
    }
    if (file.size > options.maxFileSize) {
      return {
        data,
        issues: [
          {
            path: "file",
            message: `Arquivo acima de ${options.maxFileSize} bytes`,
          },
        ],
      };
    }
    let filename = sanitizeFilename(file.filename);
    const existing = await documents.list(col.slug);
    if (existing.some((doc) => doc.data.filename === filename)) {
      filename = dedupeFilename(filename);
    }
    await storage.save(options.staticDir, filename, file.buffer);
    return {
      data: {
        ...data,
        filename,
        mimeType: file.mimeType,
        filesize: file.size,
        url: storage.publicUrl(options.staticDir, filename),
      },
      issues: [],
    };
  }

  /**
   * Persists a version snapshot and prunes beyond `maxPerDoc`, against
   * `versionsRepo` — the caller passes either the outer `versions` (the
   * draft-only update, a single write) or a transaction's `tx.versions` (spec
   * "Transações nas escritas multi-passo": the snapshot must commit or roll
   * back atomically with its document write).
   */
  async function snapshot(
    versionsRepo: CmsVersionRepository,
    col: CollectionConfig,
    parentId: string,
    data: Readonly<Record<string, unknown>>,
    status: DocumentStatus,
  ): Promise<void> {
    const options = resolveVersionOptions(col.versions);
    if (!options) {
      return;
    }
    await versionsRepo.create({ collection: col.slug, parentId, data, status });
    await versionsRepo.prune(col.slug, parentId, options.maxPerDoc);
  }

  /** `_status` is server-managed: kept only when drafts are enabled and valid. */
  function normalizeStatus(
    col: CollectionConfig,
    data: Record<string, unknown>,
    draft: boolean | undefined,
    fallback: DocumentStatus,
    incoming?: unknown,
  ): Record<string, unknown> {
    const drafts = resolveVersionOptions(col.versions)?.drafts ?? false;
    delete data._status;
    if (!drafts) {
      return data;
    }
    const status: DocumentStatus = draft
      ? "draft"
      : incoming === "draft" || incoming === "published"
        ? incoming
        : fallback;
    return { ...data, _status: status };
  }

  async function find(args: FindArgs): Promise<CmsResult<PaginatedDocs>> {
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    let accessWhere: Where | undefined;
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.read, { user });
      if (!access.allowed) {
        return forbidden;
      }
      accessWhere = access.where;
    }
    const fields = effectiveFields(col);
    const locale = readLocale(args.locale);
    const stored = await documents.list(col.slug);
    const withDrafts = args.draft
      ? await Promise.all(stored.map((doc) => draftView(col, doc)))
      : stored;
    const views = withDrafts.map((doc) => flatView(col, fields, doc, locale));
    const where = combineWhere(args.where, accessWhere);
    const filtered = where
      ? views.filter((view) => matchesWhere(where, view))
      : views;
    const sorted = sortDocs(
      filtered,
      args.sort ?? col.defaultSort ?? "-createdAt",
    );
    const pageResult = paginateDocs(
      sorted,
      args.limit ?? DEFAULT_PAGE_LIMIT,
      args.page ?? 1,
    );
    const shapeArgs: ShapeArgs = {
      user,
      locale,
      depth: args.depth ?? DEFAULT_DEPTH,
      overrideAccess: args.overrideAccess ?? false,
    };
    const docs = await Promise.all(
      pageResult.docs.map((view) => shapeDoc(col, fields, view, shapeArgs)),
    );
    return { ok: true, data: { ...pageResult, docs } };
  }

  async function findById(args: FindByIdArgs): Promise<CmsResult<CmsDocument>> {
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    let accessWhere: Where | undefined;
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.read, {
        user,
        id: args.id,
      });
      if (!access.allowed) {
        return forbidden;
      }
      accessWhere = access.where;
    }
    const stored = await documents.findById(col.slug, args.id);
    if (!stored) {
      return notFound;
    }
    const fields = effectiveFields(col);
    const locale = readLocale(args.locale);
    const source = args.draft ? await draftView(col, stored) : stored;
    const view = flatView(col, fields, source, locale);
    if (accessWhere && !matchesWhere(accessWhere, view)) {
      return forbidden;
    }
    const doc = await shapeDoc(col, fields, view, {
      user,
      locale,
      depth: args.depth ?? DEFAULT_DEPTH,
      overrideAccess: args.overrideAccess ?? false,
    });
    return { ok: true, data: doc };
  }

  async function create(args: CreateArgs): Promise<CmsResult<CmsDocument>> {
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.create, {
        user,
        data: args.data,
      });
      if (!access.allowed) {
        return forbidden;
      }
    }
    const fields = effectiveFields(col);
    const locale = localization
      ? resolveLocale(localization, args.locale)
      : undefined;

    let data = await prepareIncoming(col, fields, args.data, "create", user);
    data = applyDefaults(fields, data);

    const issues: ValidationIssue[] = [
      ...validateFields(fields, data),
      ...(await uniqueIssues(col, fields, data, locale)),
    ];
    const withPassword = applyPassword(col, args.data, data, true);
    issues.push(...withPassword.issues);
    const withFile = await applyFile(col, withPassword.data, args.file, true);
    issues.push(...withFile.issues);
    if (issues.length > 0) {
      return invalid(issues);
    }

    data = await runBeforeChange(col, withFile.data, "create", user);
    const localized = localization
      ? localizeWrite(fields, data, {}, localization, locale ?? "")
      : data;
    const payload = normalizeStatus(
      col,
      { ...localized },
      args.draft,
      "published",
      args.data._status,
    );

    // Document insert + version snapshot commit or roll back together.
    const stored = await transaction(async (tx) => {
      const created = await tx.documents.create(col.slug, payload);
      const status: DocumentStatus =
        payload._status === "draft" ? "draft" : "published";
      await snapshot(tx.versions, col, created.id, created.data, status);
      return created;
    });

    const view = flatView(col, fields, stored, locale);
    await runAfterChange(col, view, "create", user);
    const doc = await shapeDoc(col, fields, view, {
      user,
      locale,
      depth: args.depth ?? DEFAULT_DEPTH,
      overrideAccess: args.overrideAccess ?? false,
    });
    return { ok: true, data: doc };
  }

  async function update(args: UpdateArgs): Promise<CmsResult<CmsDocument>> {
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    const stored = await documents.findById(col.slug, args.id);
    if (!stored) {
      return notFound;
    }
    const fields = effectiveFields(col);
    const locale = localization
      ? resolveLocale(localization, args.locale)
      : undefined;
    const originalView = flatView(col, fields, stored, locale);
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.update, {
        user,
        id: args.id,
        data: args.data,
      });
      if (!access.allowed) {
        return forbidden;
      }
      if (access.where && !matchesWhere(access.where, originalView)) {
        return forbidden;
      }
    }

    let data = await prepareIncoming(
      col,
      fields,
      args.data,
      "update",
      user,
      originalView,
    );

    const merged = { ...originalView, ...data };
    const issues: ValidationIssue[] = [
      ...validateFields(fields, merged),
      ...(await uniqueIssues(col, fields, data, locale, args.id)),
    ];
    const withPassword = applyPassword(col, args.data, data, false);
    issues.push(...withPassword.issues);
    const withFile = await applyFile(col, withPassword.data, args.file, false);
    issues.push(...withFile.issues);
    if (issues.length > 0) {
      return invalid(issues);
    }
    data = await runBeforeChange(
      col,
      withFile.data,
      "update",
      user,
      originalView,
    );

    const localized = localization
      ? localizeWrite(fields, data, stored.data, localization, locale ?? "")
      : data;
    const candidate = normalizeStatus(
      col,
      { ...stored.data, ...localized },
      args.draft,
      (stored.data._status as DocumentStatus | undefined) ?? "published",
      args.data._status,
    );

    const drafts = resolveVersionOptions(col.versions)?.drafts ?? false;
    if (drafts && args.draft) {
      // Draft save: snapshot only (single write, no transaction needed) — the
      // published document stays untouched.
      await snapshot(versions, col, stored.id, candidate, "draft");
      const draftStored: StoredCmsDocument = {
        ...stored,
        data: candidate,
        updatedAt: new Date().toISOString(),
      };
      const view = flatView(col, fields, draftStored, locale);
      await runAfterChange(col, view, "update", user, originalView);
      const doc = await shapeDoc(col, fields, view, {
        user,
        locale,
        depth: args.depth ?? DEFAULT_DEPTH,
        overrideAccess: args.overrideAccess ?? false,
      });
      return { ok: true, data: doc };
    }

    // Document update + version snapshot commit or roll back together.
    const updated = await transaction(async (tx) => {
      const updatedDoc = await tx.documents.update(
        col.slug,
        args.id,
        candidate,
      );
      if (!updatedDoc) {
        return undefined;
      }
      const status: DocumentStatus =
        candidate._status === "draft" ? "draft" : "published";
      await snapshot(tx.versions, col, updatedDoc.id, updatedDoc.data, status);
      return updatedDoc;
    });
    if (!updated) {
      return notFound;
    }
    const view = flatView(col, fields, updated, locale);
    await runAfterChange(col, view, "update", user, originalView);
    const doc = await shapeDoc(col, fields, view, {
      user,
      locale,
      depth: args.depth ?? DEFAULT_DEPTH,
      overrideAccess: args.overrideAccess ?? false,
    });
    return { ok: true, data: doc };
  }

  async function deleteDoc(args: DeleteArgs): Promise<CmsResult<CmsDocument>> {
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    const stored = await documents.findById(col.slug, args.id);
    if (!stored) {
      return notFound;
    }
    const fields = effectiveFields(col);
    const view = flatView(col, fields, stored, readLocale(undefined));
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.delete, {
        user,
        id: args.id,
      });
      if (!access.allowed) {
        return forbidden;
      }
      if (access.where && !matchesWhere(access.where, view)) {
        return forbidden;
      }
    }
    for (const hook of col.hooks?.beforeDelete ?? []) {
      await hook({
        collection: col.slug,
        operation: "delete",
        user,
        doc: view,
      });
    }
    const uploadOptions = resolveUploadOptions(col.upload);
    if (uploadOptions && typeof stored.data.filename === "string") {
      // Best-effort (spec G6): a storage failure never blocks the delete.
      try {
        await storage.remove(uploadOptions.staticDir, stored.data.filename);
      } catch {
        // mapped to a no-op: the document delete proceeds
      }
    }
    // Document delete + version cleanup commit or roll back together.
    await transaction(async (tx) => {
      await tx.documents.delete(col.slug, args.id);
      await tx.versions.deleteByParent(col.slug, args.id);
    });
    for (const hook of col.hooks?.afterDelete ?? []) {
      await hook({
        collection: col.slug,
        operation: "delete",
        user,
        doc: view,
      });
    }
    const doc = applyFieldReadAccess(col, fields, view, user) as CmsDocument;
    return { ok: true, data: doc };
  }

  async function count(
    args: CountArgs,
  ): Promise<CmsResult<{ totalDocs: number }>> {
    const result = await find({
      collection: args.collection,
      user: args.user,
      overrideAccess: args.overrideAccess,
      where: args.where,
      depth: 0,
      limit: 1,
    });
    if (!result.ok) {
      return result;
    }
    return { ok: true, data: { totalDocs: result.data.totalDocs } };
  }

  async function findVersions(
    args: VersionsArgs,
  ): Promise<CmsResult<readonly CmsVersion[]>> {
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.read, {
        user,
        id: args.id,
      });
      if (!access.allowed) {
        return forbidden;
      }
    }
    const stored = await documents.findById(col.slug, args.id);
    if (!stored) {
      return notFound;
    }
    return { ok: true, data: await versions.listByParent(col.slug, args.id) };
  }

  async function restoreVersion(
    args: RestoreVersionArgs,
  ): Promise<CmsResult<CmsDocument>> {
    const version = await versions.findById(args.versionId);
    if (!version || version.collection !== args.collection) {
      return notFound;
    }
    const col = collection(args.collection);
    if (!col) {
      return { ok: false, reason: "unknown_collection" };
    }
    const user = args.user ?? null;
    const fieldsForAccess = effectiveFields(col);
    if (!args.overrideAccess) {
      const access = await evaluateAccess(col.access?.update, {
        user,
        id: version.parentId,
      });
      if (!access.allowed) {
        return forbidden;
      }
      if (access.where) {
        const parent = await documents.findById(col.slug, version.parentId);
        if (!parent) {
          return notFound;
        }
        const parentView = flatView(
          col,
          fieldsForAccess,
          parent,
          readLocale(undefined),
        );
        if (!matchesWhere(access.where, parentView)) {
          return forbidden;
        }
      }
    }
    // Document update + version snapshot commit or roll back together.
    const updated = await transaction(async (tx) => {
      const updatedDoc = await tx.documents.update(
        col.slug,
        version.parentId,
        version.data,
      );
      if (!updatedDoc) {
        return undefined;
      }
      await snapshot(
        tx.versions,
        col,
        updatedDoc.id,
        updatedDoc.data,
        version.status,
      );
      return updatedDoc;
    });
    if (!updated) {
      return notFound;
    }
    const fields = fieldsForAccess;
    const locale = readLocale(undefined);
    const view = flatView(col, fields, updated, locale);
    const doc = await shapeDoc(col, fields, view, {
      user,
      locale,
      depth: DEFAULT_DEPTH,
      overrideAccess: args.overrideAccess ?? false,
    });
    return { ok: true, data: doc };
  }

  async function findGlobal(args: GlobalArgs): Promise<CmsResult<CmsDocument>> {
    const globalConfig = global(args.slug);
    if (!globalConfig) {
      return { ok: false, reason: "unknown_global" };
    }
    const user = args.user ?? null;
    if (!args.overrideAccess) {
      const access = await evaluateAccess(globalConfig.access?.read, { user });
      if (!access.allowed) {
        return forbidden;
      }
    }
    const stored = await globals.find(args.slug);
    const locale = readLocale(args.locale);
    let doc: CmsDocument = {
      ...flatten(globalConfig.fields, stored?.data ?? {}, locale),
      id: args.slug,
      globalType: args.slug,
      createdAt: stored?.updatedAt ?? new Date(0).toISOString(),
      updatedAt: stored?.updatedAt ?? new Date(0).toISOString(),
    } as CmsDocument;
    for (const hook of globalConfig.hooks?.afterRead ?? []) {
      const replaced = await hook({
        collection: args.slug,
        operation: "read",
        user,
        doc,
      });
      doc = (replaced ?? doc) as CmsDocument;
    }
    if ((args.depth ?? DEFAULT_DEPTH) > 0) {
      doc = (await populateFields(globalConfig.fields, doc, {
        user,
        locale,
        depth: args.depth ?? DEFAULT_DEPTH,
        overrideAccess: args.overrideAccess ?? false,
      })) as CmsDocument;
    }
    return { ok: true, data: doc };
  }

  async function updateGlobal(
    args: UpdateGlobalArgs,
  ): Promise<CmsResult<CmsDocument>> {
    const globalConfig = global(args.slug);
    if (!globalConfig) {
      return { ok: false, reason: "unknown_global" };
    }
    const user = args.user ?? null;
    if (!args.overrideAccess) {
      const access = await evaluateAccess(globalConfig.access?.update, {
        user,
        data: args.data,
      });
      if (!access.allowed) {
        return forbidden;
      }
    }
    const fields = globalConfig.fields;
    const locale = localization
      ? resolveLocale(localization, args.locale)
      : undefined;
    const stored = await globals.find(args.slug);
    const storedData = stored?.data ?? {};

    let data = sanitizeData(fields, args.data);
    for (const hook of globalConfig.hooks?.beforeValidate ?? []) {
      const replaced = await hook({
        collection: args.slug,
        operation: "update",
        user,
        data,
      });
      data = replaced ? { ...replaced } : data;
    }
    data = applyDefaults(fields, data);
    const merged = { ...flatten(fields, storedData, locale), ...data };
    const issues = validateFields(fields, merged);
    if (issues.length > 0) {
      return invalid(issues);
    }
    for (const hook of globalConfig.hooks?.beforeChange ?? []) {
      const replaced = await hook({
        collection: args.slug,
        operation: "update",
        user,
        data,
      });
      data = replaced ? { ...replaced } : data;
    }
    const localized = localization
      ? localizeWrite(fields, data, storedData, localization, locale ?? "")
      : data;
    const saved = await globals.upsert(args.slug, {
      ...storedData,
      ...localized,
    });
    const doc: CmsDocument = {
      ...flatten(fields, saved.data, locale),
      id: args.slug,
      globalType: args.slug,
      createdAt: saved.updatedAt,
      updatedAt: saved.updatedAt,
    } as CmsDocument;
    for (const hook of globalConfig.hooks?.afterChange ?? []) {
      await hook({ collection: args.slug, operation: "update", user, doc });
    }
    return { ok: true, data: doc };
  }

  return {
    config,
    collection,
    global,
    find,
    findById,
    create,
    update,
    delete: deleteDoc,
    count,
    findVersions,
    restoreVersion,
    findGlobal,
    updateGlobal,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
