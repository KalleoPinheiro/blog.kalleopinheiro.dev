import { beforeEach, describe, expect, it, vi } from "vitest";
import { truncateAllTables } from "../../../setup/test-db";

vi.mock("@/modules/auth/services/session", () => ({
  requireAdminSession: vi.fn(),
}));

import { DELETE, GET, PATCH } from "@/app/api/posts/[id]/route";
import { requireAdminSession } from "@/modules/auth/services/session";
import { getPostRepository } from "@/modules/posts/data/post.repository";

const sessionMock = vi.mocked(requireAdminSession);
const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};
const VALID_BUT_MISSING = "11111111-1111-4111-8111-111111111111";

function contextFor(id: string) {
  return { params: Promise.resolve({ id }) };
}

function seedOne() {
  return getPostRepository().create({
    slug: "id-route-post",
    category: "ts",
    title: "Id route post",
    excerpt: "Resumo",
    date: "01 Jun 2026",
    readMin: 5,
    author: "Autor",
    tags: ["TypeScript"],
  });
}

beforeEach(async () => {
  await truncateAllTables();
  sessionMock.mockReset();
  sessionMock.mockResolvedValue(adminClaims);
});

describe("Dado o endpoint GET /api/posts/[id]", () => {
  it("Deve retornar o post quando o id existe", async () => {
    const created = await seedOne();
    const response = await GET(
      new Request("http://localhost"),
      contextFor(created.id),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.id).toBe(created.id);
  });

  it("Deve responder 404 quando o id é válido mas inexistente", async () => {
    const response = await GET(
      new Request("http://localhost"),
      contextFor(VALID_BUT_MISSING),
    );
    expect(response.status).toBe(404);
  });

  it("Deve responder 400 quando o id não é um uuid", async () => {
    const response = await GET(
      new Request("http://localhost"),
      contextFor("not-a-uuid"),
    );
    expect(response.status).toBe(400);
  });
});

describe("Dado o endpoint PATCH /api/posts/[id]", () => {
  it("Deve responder 401 sem sessão", async () => {
    sessionMock.mockResolvedValue(null);
    const created = await seedOne();
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ title: "x" }),
    });
    const response = await PATCH(request, contextFor(created.id));
    expect(response.status).toBe(401);
  });

  it("Deve atualizar um post existente", async () => {
    const created = await seedOne();
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ title: "Editado" }),
    });
    const response = await PATCH(request, contextFor(created.id));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.title).toBe("Editado");
  });

  it("Deve responder 404 ao atualizar um id inexistente", async () => {
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ title: "x" }),
    });
    const response = await PATCH(request, contextFor(VALID_BUT_MISSING));
    expect(response.status).toBe(404);
  });

  it("Deve responder 400 quando o patch é inválido", async () => {
    const created = await seedOne();
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({}),
    });
    const response = await PATCH(request, contextFor(created.id));
    expect(response.status).toBe(400);
  });
});

describe("Dado o endpoint DELETE /api/posts/[id]", () => {
  it("Deve remover um post existente respondendo 204", async () => {
    const created = await seedOne();
    const response = await DELETE(
      new Request("http://localhost"),
      contextFor(created.id),
    );
    expect(response.status).toBe(204);
  });

  it("Deve responder 404 ao remover um id inexistente", async () => {
    const response = await DELETE(
      new Request("http://localhost"),
      contextFor(VALID_BUT_MISSING),
    );
    expect(response.status).toBe(404);
  });
});
