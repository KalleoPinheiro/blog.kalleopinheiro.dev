import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/services/session", () => ({
  requireAdminSession: vi.fn(),
}));

import { GET, POST } from "@/app/api/posts/route";
import { requireAdminSession } from "@/modules/auth/services/session";

const sessionMock = vi.mocked(requireAdminSession);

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

const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/posts", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  sessionMock.mockReset();
});

describe("Dado o endpoint GET /api/posts", () => {
  it("Deve retornar a lista de posts semeados", async () => {
    const response = await GET(new NextRequest("http://localhost/api/posts"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  it("Deve responder 400 quando a query é inválida", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/posts?category=invalida"),
    );
    expect(response.status).toBe(400);
  });
});

describe("Dado o endpoint POST /api/posts", () => {
  it("Deve responder 401 sem sessão", async () => {
    sessionMock.mockResolvedValue(null);
    const response = await POST(jsonRequest(validBody));
    expect(response.status).toBe(401);
  });

  it("Deve criar um post e responder 201 quando autenticado", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const response = await POST(jsonRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data.id).toBeDefined();
    expect(body.data.title).toBe("Route post");
  });

  it("Deve responder 400 quando o payload é inválido", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const response = await POST(jsonRequest({ ...validBody, category: "x" }));
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const response = await POST(jsonRequest("{not json"));
    expect(response.status).toBe(400);
  });
});
