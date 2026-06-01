import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/posts/route";

const validBody = {
  slug: "route-post",
  category: "dev",
  title: "Route post",
  excerpt: "Resumo",
  date: "01 Jun 2026",
  readMin: 6,
  author: "Autor",
  tags: ["React"],
};

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/posts", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("Dado o endpoint GET /api/posts", () => {
  it("Deve retornar a lista de posts semeados", async () => {
    // Act
    const response = GET(new NextRequest("http://localhost/api/posts"));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("Deve responder 400 quando a query é inválida", async () => {
    // Act
    const response = GET(
      new NextRequest("http://localhost/api/posts?category=invalida"),
    );

    // Assert
    expect(response.status).toBe(400);
  });
});

describe("Dado o endpoint POST /api/posts", () => {
  it("Deve criar um post e responder 201", async () => {
    // Act
    const response = await POST(jsonRequest(validBody));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(201);
    expect(body.data.id).toBeDefined();
    expect(body.data.title).toBe("Route post");
  });

  it("Deve responder 400 quando o payload é inválido", async () => {
    // Act
    const response = await POST(jsonRequest({ ...validBody, category: "x" }));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    // Act
    const response = await POST(jsonRequest("{not json"));

    // Assert
    expect(response.status).toBe(400);
  });
});
