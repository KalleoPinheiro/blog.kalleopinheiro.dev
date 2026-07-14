/**
 * REST controller of the headless CMS (Payload-style REST, no GraphQL).
 * A single catch-all route delegates here; the controller resolves the actor
 * (Bearer JWT, API key, cms-token cookie, or the blog-admin fallback), routes
 * the segments, and maps Local API result values to HTTP statuses.
 *
 * Routes (under /api/cms):
 *   GET    /:collection                       find (where/limit/page/sort/…)
 *   POST   /:collection                       create (JSON or multipart)
 *   GET    /:collection/me                    current user of an auth collection
 *   POST   /:collection/login                 email+password → JWT + cookie
 *   POST   /:collection/logout                clears the cookie
 *   GET    /:collection/:id                   findById
 *   PATCH  /:collection/:id                   update (JSON or multipart)
 *   DELETE /:collection/:id                   delete
 *   GET    /:collection/:id/versions          version history
 *   POST   /:collection/:id/api-key           regenerate API key (self/admin)
 *   POST   /:collection/versions/:versionId   restore a version
 *   GET    /globals/:slug                     findGlobal
 *   POST   /globals/:slug                     updateGlobal
 */

import {
  jsonBodyError,
  jsonError,
  jsonOk,
  readJsonBody,
} from "@/modules/shared/http/http";
import type {
  CmsFailure,
  CmsUser,
  ValidationIssue,
} from "../domain/document.types";
import { parseWhereParam } from "../domain/where";
import type { Where } from "../domain/where.types";
import type { CmsAuthService } from "../services/auth.service";
import type { Cms, IncomingFile } from "../services/cms";
import { CMS_TOKEN_COOKIE } from "../services/cms-jwt";

export interface CmsControllerDeps {
  readonly cms: Cms;
  readonly auth: CmsAuthService;
}

export interface CmsRequestOptions {
  /** Actor resolved outside the CMS (the blog admin session), lowest priority. */
  readonly fallbackUser?: CmsUser | null;
}

interface ParsedQuery {
  readonly where?: Where;
  readonly limit?: number;
  readonly page?: number;
  readonly sort?: string;
  readonly depth?: number;
  readonly locale?: string;
  readonly draft?: boolean;
}

function parseNumber(value: string | null): number | undefined {
  if (value === null) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseQuery(
  url: URL,
): { readonly ok: true; readonly query: ParsedQuery } | { readonly ok: false } {
  const where = parseWhereParam(url.searchParams);
  if (!where.ok) {
    return { ok: false };
  }
  return {
    ok: true,
    query: {
      where: where.where,
      limit: parseNumber(url.searchParams.get("limit")),
      page: parseNumber(url.searchParams.get("page")),
      sort: url.searchParams.get("sort") ?? undefined,
      depth: parseNumber(url.searchParams.get("depth")),
      locale: url.searchParams.get("locale") ?? undefined,
      draft: url.searchParams.get("draft") === "true",
    },
  };
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) {
    return undefined;
  }
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      return rest.join("=");
    }
  }
  return undefined;
}

/** Resolves the actor: Bearer JWT → API key → cms-token cookie → fallback. */
async function resolveUser(
  deps: CmsControllerDeps,
  request: Request,
  options: CmsRequestOptions,
): Promise<CmsUser | null> {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const bearer = authorization.match(/^Bearer (.+)$/);
    if (bearer) {
      const user = await deps.auth.userFromToken(bearer[1]);
      if (user) {
        return user;
      }
    }
    const apiKey = authorization.match(/^(\S+) API-Key (.+)$/);
    if (apiKey) {
      const user = await deps.auth.userFromApiKey(apiKey[1], apiKey[2]);
      if (user) {
        return user;
      }
    }
  }
  const cookieToken = readCookie(request, CMS_TOKEN_COOKIE);
  if (cookieToken) {
    const user = await deps.auth.userFromToken(cookieToken);
    if (user) {
      return user;
    }
  }
  return options.fallbackUser ?? null;
}

function failureResponse(failure: CmsFailure, user: CmsUser | null): Response {
  switch (failure.reason) {
    case "unknown_collection":
      return jsonError("Collection desconhecida", 404);
    case "unknown_global":
      return jsonError("Global desconhecido", 404);
    case "not_found":
      return jsonError("Documento não encontrado", 404);
    case "forbidden":
      return user
        ? jsonError("Sem permissão para esta operação", 403)
        : jsonError("Não autenticado", 401);
    case "invalid":
      return jsonError(
        "Validation failed",
        400,
        failure.issues as ValidationIssue[],
      );
  }
}

interface IncomingBody {
  readonly data: Record<string, unknown>;
  readonly file?: IncomingFile;
}

/** Reads a JSON or multipart body ("file" + optional `_payload` JSON field). */
async function readBody(
  request: Request,
): Promise<
  { ok: true; body: IncomingBody } | { ok: false; response: Response }
> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return { ok: false, response: jsonError("Multipart inválido", 400) };
    }
    const payload = form.get("_payload");
    let data: Record<string, unknown> = {};
    if (typeof payload === "string" && payload !== "") {
      try {
        const parsed: unknown = JSON.parse(payload);
        if (
          parsed === null ||
          typeof parsed !== "object" ||
          Array.isArray(parsed)
        ) {
          return { ok: false, response: jsonError("_payload inválido", 400) };
        }
        data = parsed as Record<string, unknown>;
      } catch {
        return { ok: false, response: jsonError("_payload inválido", 400) };
      }
    }
    const file = form.get("file");
    if (file instanceof File) {
      return {
        ok: true,
        body: {
          data,
          file: {
            filename: file.name,
            mimeType: file.type || "application/octet-stream",
            size: file.size,
            buffer: new Uint8Array(await file.arrayBuffer()),
          },
        },
      };
    }
    return { ok: true, body: { data } };
  }

  const body = await readJsonBody(request);
  if (!body.ok) {
    return { ok: false, response: jsonBodyError(body.reason) };
  }
  if (
    body.value === null ||
    typeof body.value !== "object" ||
    Array.isArray(body.value)
  ) {
    return {
      ok: false,
      response: jsonError("Corpo deve ser um objeto JSON", 400),
    };
  }
  return { ok: true, body: { data: body.value as Record<string, unknown> } };
}

function tokenCookie(token: string, maxAgeSeconds: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${CMS_TOKEN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

function withCookie(response: Response, cookie: string): Response {
  const headers = new Headers(response.headers);
  headers.append("set-cookie", cookie);
  return new Response(response.body, { status: response.status, headers });
}

async function handleLogin(
  deps: CmsControllerDeps,
  request: Request,
  collection: string,
): Promise<Response> {
  const body = await readBody(request);
  if (!body.ok) {
    return body.response;
  }
  const { email, password } = body.body.data;
  if (typeof email !== "string" || typeof password !== "string") {
    return jsonError("Informe email e password", 400);
  }
  const result = await deps.auth.login({ collection, email, password });
  if (!result.ok) {
    switch (result.reason) {
      case "unknown_collection":
        return jsonError("Collection desconhecida", 404);
      case "not_auth_collection":
        return jsonError("Collection sem auth habilitado", 404);
      case "locked":
        return jsonError("Conta temporariamente bloqueada", 423);
      case "invalid_credentials":
        return jsonError("Credenciais inválidas", 401);
    }
  }
  const maxAge = result.data.exp - Math.floor(Date.now() / 1000);
  return withCookie(
    jsonOk(result.data),
    tokenCookie(result.data.token, maxAge),
  );
}

function handleLogout(): Response {
  return withCookie(
    jsonOk({ message: "Sessão encerrada" }),
    `${CMS_TOKEN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
}

/** Entry point used by the catch-all route handler. */
export async function handleCmsRequest(
  deps: CmsControllerDeps,
  request: Request,
  segments: readonly string[],
  options: CmsRequestOptions = {},
): Promise<Response> {
  const url = new URL(request.url);
  const parsed = parseQuery(url);
  if (!parsed.ok) {
    return jsonError("Parâmetro where inválido", 400);
  }
  const query = parsed.query;
  const method = request.method.toUpperCase();

  if (segments.length === 0) {
    return jsonError("Rota não encontrada", 404);
  }

  // Auth endpoints resolve before user resolution where possible.
  if (segments.length === 2 && segments[1] === "login" && method === "POST") {
    return handleLogin(deps, request, segments[0]);
  }
  if (segments.length === 2 && segments[1] === "logout" && method === "POST") {
    return handleLogout();
  }

  const user = await resolveUser(deps, request, options);

  if (segments[0] === "globals" && segments.length === 2) {
    const slug = segments[1];
    if (method === "GET") {
      const result = await deps.cms.findGlobal({ slug, user, ...query });
      return result.ok ? jsonOk(result.data) : failureResponse(result, user);
    }
    if (method === "POST" || method === "PATCH") {
      const body = await readBody(request);
      if (!body.ok) {
        return body.response;
      }
      const result = await deps.cms.updateGlobal({
        slug,
        user,
        data: body.body.data,
        locale: query.locale,
      });
      return result.ok ? jsonOk(result.data) : failureResponse(result, user);
    }
    return jsonError("Método não suportado", 405);
  }

  const collection = segments[0];

  if (segments.length === 1) {
    if (method === "GET") {
      const result = await deps.cms.find({ collection, user, ...query });
      return result.ok ? jsonOk(result.data) : failureResponse(result, user);
    }
    if (method === "POST") {
      const body = await readBody(request);
      if (!body.ok) {
        return body.response;
      }
      const result = await deps.cms.create({
        collection,
        user,
        data: body.body.data,
        file: body.body.file,
        locale: query.locale,
        draft: query.draft,
        depth: query.depth,
      });
      return result.ok
        ? jsonOk(result.data, 201)
        : failureResponse(result, user);
    }
    return jsonError("Método não suportado", 405);
  }

  if (segments.length === 2 && segments[1] === "me" && method === "GET") {
    const me = user && user.collection === collection ? user : null;
    return jsonOk({ user: me });
  }

  if (
    segments.length === 3 &&
    segments[1] === "versions" &&
    method === "POST"
  ) {
    const result = await deps.cms.restoreVersion({
      collection,
      versionId: segments[2],
      user,
    });
    return result.ok ? jsonOk(result.data) : failureResponse(result, user);
  }

  if (segments.length === 3 && segments[2] === "versions" && method === "GET") {
    const result = await deps.cms.findVersions({
      collection,
      id: segments[1],
      user,
    });
    return result.ok ? jsonOk(result.data) : failureResponse(result, user);
  }

  if (segments.length === 3 && segments[2] === "api-key" && method === "POST") {
    const id = segments[1];
    const allowed =
      user !== null &&
      (user.collection === "_admin" ||
        (user.collection === collection && user.id === id));
    if (!allowed) {
      return user
        ? jsonError("Sem permissão para esta operação", 403)
        : jsonError("Não autenticado", 401);
    }
    const result = await deps.auth.regenerateApiKey(collection, id);
    return result.ok
      ? jsonOk({ apiKey: result.apiKey })
      : jsonError("API key indisponível para esta collection", 404);
  }

  if (segments.length === 2) {
    const id = segments[1];
    if (method === "GET") {
      const result = await deps.cms.findById({
        collection,
        id,
        user,
        ...query,
      });
      return result.ok ? jsonOk(result.data) : failureResponse(result, user);
    }
    if (method === "PATCH" || method === "PUT") {
      const body = await readBody(request);
      if (!body.ok) {
        return body.response;
      }
      const result = await deps.cms.update({
        collection,
        id,
        user,
        data: body.body.data,
        file: body.body.file,
        locale: query.locale,
        draft: query.draft,
        depth: query.depth,
      });
      return result.ok ? jsonOk(result.data) : failureResponse(result, user);
    }
    if (method === "DELETE") {
      const result = await deps.cms.delete({ collection, id, user });
      return result.ok ? jsonOk(result.data) : failureResponse(result, user);
    }
    return jsonError("Método não suportado", 405);
  }

  return jsonError("Rota não encontrada", 404);
}
