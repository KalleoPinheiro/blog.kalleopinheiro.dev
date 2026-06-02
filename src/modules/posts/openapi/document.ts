import { OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";
import { buildRegistry } from "./registry";

/** Generates the OpenAPI 3.1 document for the Posts headless-CMS API. */
export function buildOpenApiDocument() {
  const registry = buildRegistry();
  const generator = new OpenApiGeneratorV31(registry.definitions);

  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      version: "1.0.0",
      title: "Posts Headless CMS API",
      description:
        "Mocked backend for Post entities — no database, data seeded in-memory.",
    },
    servers: [{ url: "/" }],
  });
}
