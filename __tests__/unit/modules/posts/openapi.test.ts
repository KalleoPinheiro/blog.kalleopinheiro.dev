import { describe, expect, it } from "vitest";
import { buildOpenApiDocument } from "@/modules/posts/openapi/document";
import { buildRegistry } from "@/modules/posts/openapi/registry";

describe("Dado o buildRegistry", () => {
  it("Deve registrar definições de rotas e componentes", () => {
    // Act
    const registry = buildRegistry();

    // Assert
    expect(registry.definitions.length).toBeGreaterThan(0);
  });
});

describe("Dado o buildOpenApiDocument", () => {
  const document = buildOpenApiDocument();

  it("Deve gerar um documento OpenAPI 3.1", () => {
    // Assert
    expect(document.openapi).toBe("3.1.0");
    expect(document.info.title).toBe("Posts Headless CMS API");
  });

  it("Deve incluir os caminhos de healthcheck e CRUD de posts", () => {
    // Assert
    expect(document.paths?.["/api/healthcheck"]).toBeDefined();
    expect(document.paths?.["/api/posts"]).toBeDefined();
    expect(document.paths?.["/api/posts/{id}"]).toBeDefined();
  });

  it("Deve expor os schemas de componente do domínio Post", () => {
    // Assert
    const schemas = document.components?.schemas ?? {};
    expect(schemas.Post).toBeDefined();
    expect(schemas.CreatePostInput).toBeDefined();
  });
});
