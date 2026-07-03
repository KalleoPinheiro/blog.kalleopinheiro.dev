import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/services/session", () => ({
  requireAdminSession: vi.fn(),
}));

import { requireAdminSession } from "@/modules/auth/services/session";
import {
  createPostAction,
  deletePostAction,
  getPostAction,
  listPostsAction,
  updatePostAction,
} from "@/modules/posts/actions/post.actions";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import type { CreatePostInput } from "@/modules/posts/domain/post.types";

const sessionMock = vi.mocked(requireAdminSession);
const admin = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

const MISSING_ID = "22222222-2222-4222-8222-222222222222";

const createInput: CreatePostInput = {
  slug: "action-post-direct",
  category: "dev",
  title: "Action post",
  excerpt: "Resumo",
  date: "01 Jun 2026",
  readMin: 6,
  author: "Autor",
  tags: ["React"],
};

beforeEach(() => {
  sessionMock.mockReset();
});

describe("Dado o listPostsAction", () => {
  it("Deve listar chamando o controller diretamente, sem fetch", async () => {
    // Arrange
    const created = await getPostRepository().create(createInput);

    // Act
    const result = await listPostsAction({ category: "dev" });

    // Assert
    expect(result.success).toBe(true);
    expect(result.success && result.data.some((p) => p.id === created.id)).toBe(
      true,
    );
  });

  it("Deve retornar erro de validação para uma query inválida", async () => {
    // Act
    const result = await listPostsAction({ limit: -1 } as never);

    // Assert
    expect(result.success).toBe(false);
  });
});

describe("Dado o getPostAction", () => {
  it("Deve buscar um post pelo id", async () => {
    // Arrange
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-get-direct",
    });

    // Act
    const result = await getPostAction(created.id);

    // Assert
    expect(result).toEqual({ success: true, data: created });
  });

  it("Deve retornar erro de validação para um id que não é UUID", async () => {
    // Act
    const result = await getPostAction("not-a-uuid");

    // Assert
    expect(result.success).toBe(false);
  });

  it("Deve retornar 'Post not found' para um UUID inexistente", async () => {
    // Act
    const result = await getPostAction(MISSING_ID);

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Post not found" },
    });
  });
});

describe("Dado o createPostAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    const result = await createPostAction(createInput);
    expect(result).toEqual({
      success: false,
      error: { message: "Unauthorized" },
    });
  });

  it("Deve criar quando autenticado como admin", async () => {
    sessionMock.mockResolvedValue(admin);
    const result = await createPostAction({
      ...createInput,
      slug: "action-create-direct",
    });
    expect(result.success).toBe(true);
    expect(result.success && result.data.slug).toBe("action-create-direct");
  });
});

describe("Dado o updatePostAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    const result = await updatePostAction(MISSING_ID, { title: "Novo" });
    expect(result.success).toBe(false);
  });

  it("Deve atualizar quando autenticado como admin", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-update-direct",
    });

    const result = await updatePostAction(created.id, { title: "Editado" });

    expect(result).toEqual({
      success: true,
      data: expect.objectContaining({ title: "Editado" }),
    });
  });

  it("Deve retornar 'Post not found' para um id inexistente", async () => {
    sessionMock.mockResolvedValue(admin);
    const result = await updatePostAction(MISSING_ID, { title: "x" });
    expect(result).toEqual({
      success: false,
      error: { message: "Post not found" },
    });
  });
});

describe("Dado o deletePostAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    const result = await deletePostAction(MISSING_ID);
    expect(result.success).toBe(false);
  });

  it("Deve retornar sucesso com data nula ao remover", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-delete-direct",
    });

    const result = await deletePostAction(created.id);

    expect(result).toEqual({ success: true, data: null });
  });

  it("Deve retornar 'Post not found' para um id inexistente", async () => {
    sessionMock.mockResolvedValue(admin);
    const result = await deletePostAction(MISSING_ID);
    expect(result).toEqual({
      success: false,
      error: { message: "Post not found" },
    });
  });
});
