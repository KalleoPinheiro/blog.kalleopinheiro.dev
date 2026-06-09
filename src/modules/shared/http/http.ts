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

/** Safely parses a JSON request body, signalling malformed payloads. */
export async function readJsonBody(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false };
  }
}
