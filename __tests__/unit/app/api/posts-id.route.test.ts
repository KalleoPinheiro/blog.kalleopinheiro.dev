import { describe, expect, it } from "vitest";
import { DELETE, GET, PATCH } from "@/app/api/posts/[id]/route";
import { getPostRepository } from "@/modules/posts/data/post.repository";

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

describe("Dado o endpoint GET /api/posts/[id]", () => {
  it("Deve retornar o post quando o id existe", async () => {
    // Arrange
    const created = seedOne();

    // Act
    const response = await GET(
      new Request("http://localhost"),
      contextFor(created.id),
    );
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.data.id).toBe(created.id);
  });

  it("Deve responder 404 quando o id é válido mas inexistente", async () => {
    // Act
    const response = await GET(
      new Request("http://localhost"),
      contextFor(VALID_BUT_MISSING),
    );

    // Assert
    expect(response.status).toBe(404);
  });

  it("Deve responder 400 quando o id não é um uuid", async () => {
    // Act
    const response = await GET(
      new Request("http://localhost"),
      contextFor("not-a-uuid"),
    );

    // Assert
    expect(response.status).toBe(400);
  });
});

describe("Dado o endpoint PATCH /api/posts/[id]", () => {
  it("Deve atualizar um post existente", async () => {
    // Arrange
    const created = seedOne();
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ title: "Editado" }),
    });

    // Act
    const response = await PATCH(request, contextFor(created.id));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.data.title).toBe("Editado");
  });

  it("Deve responder 404 ao atualizar um id inexistente", async () => {
    // Arrange
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({ title: "x" }),
    });

    // Act
    const response = await PATCH(request, contextFor(VALID_BUT_MISSING));

    // Assert
    expect(response.status).toBe(404);
  });

  it("Deve responder 400 quando o patch é inválido", async () => {
    // Arrange
    const created = seedOne();
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: JSON.stringify({}),
    });

    // Act
    const response = await PATCH(request, contextFor(created.id));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é malformado", async () => {
    // Arrange
    const created = seedOne();
    const request = new Request("http://localhost", {
      method: "PATCH",
      body: "{bad",
    });

    // Act
    const response = await PATCH(request, contextFor(created.id));

    // Assert
    expect(response.status).toBe(400);
  });
});

describe("Dado o endpoint DELETE /api/posts/[id]", () => {
  it("Deve remover um post existente respondendo 204", async () => {
    // Arrange
    const created = seedOne();

    // Act
    const response = await DELETE(
      new Request("http://localhost"),
      contextFor(created.id),
    );

    // Assert
    expect(response.status).toBe(204);
  });

  it("Deve responder 404 ao remover um id inexistente", async () => {
    // Act
    const response = await DELETE(
      new Request("http://localhost"),
      contextFor(VALID_BUT_MISSING),
    );

    // Assert
    expect(response.status).toBe(404);
  });
});
