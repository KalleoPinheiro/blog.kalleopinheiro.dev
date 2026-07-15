/**
 * Auth for `auth: true` collections: email+password login issuing a JWT,
 * lockout after repeated failures (attempt state lives on the document,
 * the Payload model), `me` resolution, and API-key authentication.
 */

import { verifyPassword } from "@/modules/auth/services/password";
import type { CmsDocumentRepository } from "../data/document.repository";
import {
  type CollectionConfig,
  resolveAuthOptions,
} from "../domain/collection.types";
import type { CmsDocument, CmsUser } from "../domain/document.types";
import type { Cms } from "./cms";
import { signCmsToken, verifyCmsToken } from "./cms-jwt";

export interface LoginArgs {
  readonly collection: string;
  readonly email: string;
  readonly password: string;
}

export type LoginResult =
  | {
      readonly ok: true;
      readonly data: {
        readonly token: string;
        readonly exp: number;
        readonly user: CmsDocument;
      };
    }
  | { readonly ok: false; readonly reason: "unknown_collection" }
  | { readonly ok: false; readonly reason: "not_auth_collection" }
  | { readonly ok: false; readonly reason: "invalid_credentials" }
  | { readonly ok: false; readonly reason: "locked" };

function authCollection(
  cms: Cms,
  slug: string,
):
  | { readonly ok: true; readonly col: CollectionConfig }
  | {
      readonly ok: false;
      readonly reason: "unknown_collection" | "not_auth_collection";
    } {
  const col = cms.collection(slug);
  if (!col) {
    return { ok: false, reason: "unknown_collection" };
  }
  if (!col.auth) {
    return { ok: false, reason: "not_auth_collection" };
  }
  return { ok: true, col };
}

/** Turns a shaped auth document into the CmsUser actor shape. */
function toCmsUser(collection: string, doc: CmsDocument): CmsUser {
  return { ...doc, id: doc.id, collection, email: String(doc.email ?? "") };
}

export interface CmsAuthService {
  login(args: LoginArgs): Promise<LoginResult>;
  /** Resolves the actor behind a Bearer/cookie token, or null. */
  userFromToken(token: string): Promise<CmsUser | null>;
  /** Resolves the actor behind an `Authorization: <slug> API-Key <key>`. */
  userFromApiKey(collection: string, apiKey: string): Promise<CmsUser | null>;
  /** Generates and persists a fresh API key for the account. */
  regenerateApiKey(
    collection: string,
    id: string,
  ): Promise<
    { readonly ok: true; readonly apiKey: string } | { readonly ok: false }
  >;
}

interface AuthInternalDeps {
  /** Raw (unshaped) data reader — the auth internals live outside read paths. */
  readonly readRawData: (
    collection: string,
    id: string,
  ) => Promise<Readonly<Record<string, unknown>> | undefined>;
  /** Raw data writer that bypasses the pipeline (server-managed keys only). */
  readonly writeRawData: (
    collection: string,
    id: string,
    patch: Readonly<Record<string, unknown>>,
  ) => Promise<void>;
  /** Raw list used to match emails/API keys against stored data. */
  readonly listRawData: (collection: string) => Promise<
    ReadonlyArray<{
      readonly id: string;
      readonly data: Readonly<Record<string, unknown>>;
    }>
  >;
}

/** Builds the auth service over the Cms instance + raw-data accessors. */
export function createCmsAuthService(
  cms: Cms,
  deps: AuthInternalDeps,
): CmsAuthService {
  async function shapedSelf(
    collection: string,
    id: string,
  ): Promise<CmsDocument | undefined> {
    const result = await cms.findById({
      collection,
      id,
      overrideAccess: true,
      depth: 0,
    });
    if (!result.ok) {
      return undefined;
    }
    return result.data;
  }

  async function login(args: LoginArgs): Promise<LoginResult> {
    const found = authCollection(cms, args.collection);
    if (!found.ok) {
      return found;
    }
    const options = resolveAuthOptions(found.col.auth);
    if (!options) {
      return { ok: false, reason: "not_auth_collection" };
    }
    const rows = await deps.listRawData(args.collection);
    const row = rows.find((candidate) => candidate.data.email === args.email);
    if (!row) {
      return { ok: false, reason: "invalid_credentials" };
    }

    const lockUntil = row.data.lockUntil;
    if (typeof lockUntil === "string" && Date.parse(lockUntil) > Date.now()) {
      return { ok: false, reason: "locked" };
    }

    const hash = row.data.hash;
    const valid =
      typeof hash === "string" && verifyPassword(args.password, hash);
    if (!valid) {
      const attempts = Number(row.data.loginAttempts ?? 0) + 1;
      const patch: Record<string, unknown> = { loginAttempts: attempts };
      if (
        options.maxLoginAttempts > 0 &&
        attempts >= options.maxLoginAttempts
      ) {
        patch.lockUntil = new Date(Date.now() + options.lockTime).toISOString();
        patch.loginAttempts = 0;
      }
      await deps.writeRawData(args.collection, row.id, patch);
      return { ok: false, reason: "invalid_credentials" };
    }

    await deps.writeRawData(args.collection, row.id, {
      loginAttempts: 0,
      lockUntil: null,
    });
    const user = await shapedSelf(args.collection, row.id);
    if (!user) {
      return { ok: false, reason: "invalid_credentials" };
    }
    const { token, exp } = await signCmsToken(
      { id: row.id, collection: args.collection, email: args.email },
      options.tokenExpiration,
    );
    for (const hook of found.col.hooks?.afterLogin ?? []) {
      await hook({
        collection: args.collection,
        user: toCmsUser(args.collection, user),
      });
    }
    return { ok: true, data: { token, exp, user } };
  }

  async function userFromToken(token: string): Promise<CmsUser | null> {
    const claims = await verifyCmsToken(token);
    if (!claims) {
      return null;
    }
    const found = authCollection(cms, claims.collection);
    if (!found.ok) {
      return null;
    }
    const doc = await shapedSelf(claims.collection, claims.id);
    if (!doc) {
      return null;
    }
    return toCmsUser(claims.collection, doc);
  }

  async function userFromApiKey(
    collection: string,
    apiKey: string,
  ): Promise<CmsUser | null> {
    const found = authCollection(cms, collection);
    if (!found.ok) {
      return null;
    }
    const options = resolveAuthOptions(found.col.auth);
    if (!options?.useAPIKey || apiKey === "") {
      return null;
    }
    const rows = await deps.listRawData(collection);
    const row = rows.find((candidate) => candidate.data.apiKey === apiKey);
    if (!row) {
      return null;
    }
    const doc = await shapedSelf(collection, row.id);
    return doc ? toCmsUser(collection, doc) : null;
  }

  async function regenerateApiKey(
    collection: string,
    id: string,
  ): Promise<
    { readonly ok: true; readonly apiKey: string } | { readonly ok: false }
  > {
    const found = authCollection(cms, collection);
    if (!found.ok) {
      return { ok: false };
    }
    const options = resolveAuthOptions(found.col.auth);
    if (!options?.useAPIKey) {
      return { ok: false };
    }
    const existing = await deps.readRawData(collection, id);
    if (!existing) {
      return { ok: false };
    }
    const apiKey = crypto.randomUUID();
    await deps.writeRawData(collection, id, { apiKey });
    return { ok: true, apiKey };
  }

  return { login, userFromToken, userFromApiKey, regenerateApiKey };
}

/**
 * Wires the auth service to a document repository: auth state (hash,
 * loginAttempts, lockUntil, apiKey) is server-managed raw data that never
 * crosses the shaped read paths.
 */
export function createCmsAuthServiceFromRepository(
  cms: Cms,
  documents: CmsDocumentRepository,
): CmsAuthService {
  return createCmsAuthService(cms, {
    readRawData: async (collection, id) =>
      (await documents.findById(collection, id))?.data,
    writeRawData: async (collection, id, patch) => {
      const existing = await documents.findById(collection, id);
      if (existing) {
        await documents.update(collection, id, { ...existing.data, ...patch });
      }
    },
    listRawData: async (collection) =>
      (await documents.list(collection)).map((doc) => ({
        id: doc.id,
        data: doc.data,
      })),
  });
}
