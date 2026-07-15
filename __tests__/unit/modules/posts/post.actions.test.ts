// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { truncateAllTables } from "../../../setup/test-db";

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
import {
  getPostRepository,
  PostgresPostRepository,
} from "@/modules/posts/data/post.repository";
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

beforeEach(async () => {
  sessionMock.mockReset();
  await truncateAllTables();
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
    // Arrange
    sessionMock.mockResolvedValue(null);

    // Act
    const result = await createPostAction(createInput);

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Unauthorized" },
    });
  });

  it("Deve criar quando autenticado como admin", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);

    // Act
    const result = await createPostAction({
      ...createInput,
      slug: "action-create-direct",
    });

    // Assert
    expect(result.success).toBe(true);
    expect(result.success && result.data.slug).toBe("action-create-direct");
  });

  it("Deve retornar erro genérico quando o repositório lança", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);
    const spy = vi
      .spyOn(PostgresPostRepository.prototype, "create")
      .mockRejectedValue(new Error("db down"));

    // Act
    const result = await createPostAction({
      ...createInput,
      slug: "action-create-throws",
    });

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Unexpected error" },
    });
    spy.mockRestore();
  });
});

describe("Dado o updatePostAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    // Arrange
    sessionMock.mockResolvedValue(null);

    // Act
    const result = await updatePostAction(MISSING_ID, { title: "Novo" });

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Unauthorized" },
    });
  });

  it("Deve atualizar quando autenticado como admin", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-update-direct",
    });

    // Act
    const result = await updatePostAction(created.id, { title: "Editado" });

    // Assert
    expect(result).toEqual({
      success: true,
      data: expect.objectContaining({ title: "Editado" }),
    });
  });

  it("Deve retornar 'Post not found' para um id inexistente", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);

    // Act
    const result = await updatePostAction(MISSING_ID, { title: "x" });

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Post not found" },
    });
  });

  it("Deve retornar erro genérico quando o repositório lança", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-update-throws",
    });
    const spy = vi
      .spyOn(PostgresPostRepository.prototype, "update")
      .mockRejectedValue(new Error("db down"));

    // Act
    const result = await updatePostAction(created.id, { title: "x" });

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Unexpected error" },
    });
    spy.mockRestore();
  });
});

describe("Dado o deletePostAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    // Arrange
    sessionMock.mockResolvedValue(null);

    // Act
    const result = await deletePostAction(MISSING_ID);

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Unauthorized" },
    });
  });

  it("Deve retornar sucesso com data nula ao remover", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-delete-direct",
    });

    // Act
    const result = await deletePostAction(created.id);

    // Assert
    expect(result).toEqual({ success: true, data: null });
  });

  it("Deve retornar 'Post not found' para um id inexistente", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);

    // Act
    const result = await deletePostAction(MISSING_ID);

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Post not found" },
    });
  });

  it("Deve retornar erro genérico quando o repositório lança", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);
    const created = await getPostRepository().create({
      ...createInput,
      slug: "action-delete-throws",
    });
    const spy = vi
      .spyOn(PostgresPostRepository.prototype, "remove")
      .mockRejectedValue(new Error("db down"));

    // Act
    const result = await deletePostAction(created.id);

    // Assert
    expect(result).toEqual({
      success: false,
      error: { message: "Unexpected error" },
    });
    spy.mockRestore();
  });
});
