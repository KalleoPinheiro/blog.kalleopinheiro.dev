import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (key: string) => (key === "host" ? "localhost:3000" : null),
  }),
}));

import {
  createPostAction,
  deletePostAction,
  getPostAction,
  listPostsAction,
  updatePostAction,
} from "@/modules/posts/actions/post.actions";
import type { CreatePostInput } from "@/modules/posts/domain/post.types";

const fetchMock = vi.fn();

function mockJsonResponse(payload: unknown, status = 200) {
  fetchMock.mockResolvedValue({
    status,
    json: async () => payload,
  } as Response);
}

const createInput: CreatePostInput = {
  slug: "action-post",
  category: "dev",
  title: "Action post",
  excerpt: "Resumo",
  date: "01 Jun 2026",
  readMin: 6,
  author: "Autor",
  tags: ["React"],
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Dado o listPostsAction", () => {
  it("Deve montar a query string e chamar o endpoint de listagem", async () => {
    // Arrange
    mockJsonResponse({ success: true, data: [] });

    // Act
    await listPostsAction({ category: "dev", limit: 5 });

    // Assert
    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:3000/api/posts?category=dev&limit=5");
  });

  it("Deve chamar sem query string quando não há filtros", async () => {
    // Arrange
    mockJsonResponse({ success: true, data: [] });

    // Act
    await listPostsAction();

    // Assert
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:3000/api/posts");
  });
});

describe("Dado o getPostAction", () => {
  it("Deve buscar um post pelo id", async () => {
    // Arrange
    mockJsonResponse({ success: true, data: { id: "abc" } });

    // Act
    const result = await getPostAction("abc");

    // Assert
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:3000/api/posts/abc",
    );
    expect(result).toEqual({ success: true, data: { id: "abc" } });
  });
});

describe("Dado o createPostAction", () => {
  it("Deve enviar POST com o corpo serializado", async () => {
    // Arrange
    mockJsonResponse({ success: true, data: createInput }, 201);

    // Act
    await createPostAction(createInput);

    // Assert
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(createInput);
  });
});

describe("Dado o updatePostAction", () => {
  it("Deve enviar PATCH com o patch serializado", async () => {
    // Arrange
    mockJsonResponse({ success: true, data: {} });

    // Act
    await updatePostAction("abc", { title: "Novo" });

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:3000/api/posts/abc");
    expect(init.method).toBe("PATCH");
  });
});

describe("Dado o deletePostAction", () => {
  it("Deve retornar sucesso com data nula no status 204", async () => {
    // Arrange
    mockJsonResponse(undefined, 204);

    // Act
    const result = await deletePostAction("abc");

    // Assert
    expect(result).toEqual({ success: true, data: null });
  });
});
