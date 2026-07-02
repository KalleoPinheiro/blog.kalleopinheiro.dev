import type { z } from "zod";

/** Structured error envelope returned across API layers. */
export interface ApiError {
  readonly message: string;
  readonly issues?: ReadonlyArray<{
    readonly path: string;
    readonly message: string;
  }>;
}

/** Serialises a successful payload into a JSON Response with the given status. */
export function jsonOk<TData>(data: TData, status = 200): Response {
  return Response.json({ success: true, data }, { status });
}

/** Serialises an error payload into a JSON Response with the given status. */
export function jsonError(
  message: string,
  status: number,
  issues?: ApiError["issues"],
): Response {
  const error: ApiError = issues ? { message, issues } : { message };
  return Response.json({ success: false, error }, { status });
}

/** Maps a ZodError into the structured ApiError shape. */
export function formatZodError(error: z.ZodError): ApiError {
  return {
    message: "Validation failed",
    issues: error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  };
}

/** Convenience: builds a 400 Response from a ZodError. */
export function zodErrorResponse(error: z.ZodError): Response {
  const { message, issues } = formatZodError(error);
  return jsonError(message, 400, issues);
}

/** Default cap on a JSON request body (spec S2 hardening) when none is given. */
const DEFAULT_MAX_BODY_BYTES = 1_000_000;

export type ReadJsonBodyResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly reason: "malformed" | "too_large" };

/** Maps a `readJsonBody` failure to its HTTP error Response. */
export function jsonBodyError(
  reason: Extract<ReadJsonBodyResult, { ok: false }>["reason"],
): Response {
  return reason === "too_large"
    ? jsonError("Payload too large", 413)
    : jsonError("Malformed JSON body", 400);
}

/**
 * Safely parses a JSON request body, capped at `maxBytes` (spec S2). Rejects
 * with `too_large` up front when `Content-Length` declares an oversized body,
 * and again while streaming — so a spoofed or absent header can't bypass the
 * cap. Any other parse failure is `malformed`.
 */
export async function readJsonBody(
  request: Request,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES,
): Promise<ReadJsonBodyResult> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, reason: "too_large" };
  }

  if (!request.body) {
    try {
      return { ok: true, value: await request.json() };
    } catch {
      return { ok: false, reason: "malformed" };
    }
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return { ok: false, reason: "too_large" };
    }
    chunks.push(value);
  }

  try {
    const text = new TextDecoder().decode(concatChunks(chunks, total));
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}

/** Joins streamed body chunks into a single buffer for decoding. */
function concatChunks(
  chunks: readonly Uint8Array[],
  total: number,
): Uint8Array {
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}
