import { buildOpenApiDocument } from "@/modules/posts/openapi/document";

export const dynamic = "force-static";

export function GET(): Response {
  return Response.json(buildOpenApiDocument());
}
