import {
  ingestRawItem,
  listRawItems,
} from "@/modules/curation/api/curation.controller";
import { withCurationTransaction } from "@/modules/curation/data/curation.transaction";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { canonicalizeSourceUrl } from "@/modules/curation/domain/canonicalize-source-url";
import {
  createRawItemSchema,
  rawItemStatusSchema,
} from "@/modules/curation/domain/raw-item.schema";
import { runRoutineList } from "@/modules/routines/api/routine-list";
import { runRoutinePost } from "@/modules/routines/api/routine-post";

export const dynamic = "force-dynamic";

/**
 * Read routine endpoint (spec §5.2). Bearer-authenticated; lists raw items,
 * optionally filtered by `?status=` — `ideate` reads `?status=queued`.
 */
export async function GET(request: Request): Promise<Response> {
  return runRoutineList(request, {
    statusSchema: rawItemStatusSchema,
    list: (status) => listRawItems(getRawItemRepository(), status),
  });
}

/**
 * Best-effort canonical URL for the idempotency fingerprint, so cosmetically
 * different but semantically identical requests (tracking params, case,
 * fragment) hash the same and a legit retry replays instead of conflicting. An
 * unparseable URL falls back to the raw value — the handler still rejects it
 * with 400 via the controller's canonicalization.
 */
function canonicalUrlOrRaw(raw: string): string {
  try {
    return canonicalizeSourceUrl(raw);
  } catch {
    return raw;
  }
}

/**
 * Ingest routine endpoint (spec §5.2). Bearer-authenticated, idempotent per
 * `Idempotency-Key`, and content-deduplicated on the canonical `sourceUrl`.
 */
export async function POST(request: Request): Promise<Response> {
  return runRoutinePost(request, {
    route: "/api/routines/raw-items",
    schema: createRawItemSchema,
    fingerprintPayload: (data) => ({
      ...data,
      sourceUrl: canonicalUrlOrRaw(data.sourceUrl),
    }),
    handle: async (data) => {
      const result = await ingestRawItem(withCurationTransaction, data);
      if (!result.ok) {
        return {
          status: 400,
          body: { success: false, error: { message: "Invalid sourceUrl" } },
        };
      }
      // No row returned → the URL was already ingested (dedup no-op).
      return result.created
        ? { status: 201, body: { success: true, data: result.created } }
        : {
            status: 200,
            body: { success: true, data: { deduplicated: true } },
          };
    },
  });
}
