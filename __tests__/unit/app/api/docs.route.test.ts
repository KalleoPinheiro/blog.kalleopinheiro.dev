import { describe, expect, it } from "vitest";
import { GET as docsGet } from "@/app/api/docs/route";
import { GET as referenceGet } from "@/app/api-reference/route";

describe("Dado o endpoint GET /api/docs", () => {
  it("Deve servir o documento OpenAPI em JSON", async () => {
    // Act
    const response = docsGet();
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.openapi).toBe("3.1.0");
  });
});

describe("Dado o endpoint GET /api-reference", () => {
  it("Deve renderizar a referência interativa Scalar", () => {
    // Act
    const response = referenceGet();

    // Assert
    expect(response).toBeInstanceOf(Response);
    expect(response.status).toBe(200);
  });
});
