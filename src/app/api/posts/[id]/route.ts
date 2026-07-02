import { requireAdminSession } from "@/modules/auth/services/session";
import {
  getPost,
  removePost,
  updatePost,
} from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import {
  idParamSchema,
  updatePostSchema,
} from "@/modules/posts/domain/post.schema";
import {
  jsonError,
  jsonOk,
  readJsonBody,
  zodErrorResponse,
} from "@/modules/shared/http/http";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const NOT_FOUND = "Post not found";

async function resolveId(
  context: RouteContext,
): Promise<{ ok: true; id: string } | { ok: false; response: Response }> {
  const parsed = idParamSchema.safeParse(await context.params);
  if (!parsed.success) {
    return { ok: false, response: zodErrorResponse(parsed.error) };
  }
  return { ok: true, id: parsed.data.id };
}

export async function GET(
  _request: Request,
  context: RouteContext,
): Promise<Response> {
  const resolved = await resolveId(context);
  if (!resolved.ok) {
    return resolved.response;
  }
  const post = await getPost(getPostRepository(), resolved.id);
  return post ? jsonOk(post) : jsonError(NOT_FOUND, 404);
}

async function handleUpdate(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  if (!(await requireAdminSession())) {
    return jsonError("Unauthorized", 401);
  }
  const resolved = await resolveId(context);
  if (!resolved.ok) {
    return resolved.response;
  }
  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.reason === "too_large"
      ? jsonError("Payload too large", 413)
      : jsonError("Malformed JSON body", 400);
  }
  const parsed = updatePostSchema.safeParse(body.value);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }
  const updated = await updatePost(
    getPostRepository(),
    resolved.id,
    parsed.data,
  );
  return updated ? jsonOk(updated) : jsonError(NOT_FOUND, 404);
}

export const PUT = handleUpdate;
export const PATCH = handleUpdate;

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<Response> {
  if (!(await requireAdminSession())) {
    return jsonError("Unauthorized", 401);
  }
  const resolved = await resolveId(context);
  if (!resolved.ok) {
    return resolved.response;
  }
  const removed = await removePost(getPostRepository(), resolved.id);
  return removed
    ? new Response(null, { status: 204 })
    : jsonError(NOT_FOUND, 404);
}
