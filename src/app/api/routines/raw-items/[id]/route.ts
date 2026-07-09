import { z } from "zod";
import { requireBearerToken } from "@/modules/auth/services/routine-auth";
import { findRawItem } from "@/modules/curation/api/curation.controller";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import type { RouteContext } from "@/modules/routines/api/routine-transition";
import { jsonError, jsonOk } from "@/modules/shared/http/http";

export const dynamic = "force-dynamic";

const idSchema = z.uuid();

/**
 * Read routine endpoint (spec 008 §5). Bearer-authenticated; returns one raw
 * item by id so the enrich routine can resolve a proposal's `rawItemId` to its
 * `sourceUrl` (and then fetch the source article). 404 when the id is unknown.
 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  if (!requireBearerToken(request)) {
    return jsonError("Unauthorized", 401);
  }

  const parsed = idSchema.safeParse((await context.params).id);
  if (!parsed.success) {
    return jsonError("Invalid id", 400);
  }

  const item = await findRawItem(getRawItemRepository(), parsed.data);
  return item ? jsonOk(item) : jsonError("Not found", 404);
}
