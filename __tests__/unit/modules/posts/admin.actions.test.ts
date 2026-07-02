import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache:
    <TArgs extends unknown[], TResult>(
      fn: (...args: TArgs) => Promise<TResult>,
    ) =>
    (...args: TArgs) =>
      fn(...args),
}));
vi.mock("@/modules/auth/services/session", () => ({ readSession: vi.fn() }));

import { revalidateTag } from "next/cache";
import { readSession } from "@/modules/auth/services/session";
import {
  adminCreatePost,
  adminDeletePost,
  adminUpdatePost,
} from "@/modules/posts/actions/admin.actions";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import { HOME_POSTS_CACHE_TAG } from "@/modules/posts/services/home-posts-cache";

const sessionMock = vi.mocked(readSession);
const admin = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

const validInput = {
  slug: "admin-action-post",
  category: "dev" as const,
  title: "Admin action post",
  excerpt: "Resumo",
  date: "01 Jun 2026",
  readMin: 5,
  author: "Autor",
  tags: ["React"],
};

const MISSING_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  sessionMock.mockReset();
});

describe("Dado o adminCreatePost", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await adminCreatePost(validInput)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve criar quando autenticado como admin", async () => {
    sessionMock.mockResolvedValue(admin);
    expect(await adminCreatePost(validInput)).toEqual({ success: true });
  });

  it("Deve invalidar o cache da home (P1, Fase 10) ao criar", async () => {
    sessionMock.mockResolvedValue(admin);
    vi.mocked(revalidateTag).mockClear();
    await adminCreatePost({ ...validInput, slug: "admin-cache-invalidation" });
    expect(revalidateTag).toHaveBeenCalledWith(HOME_POSTS_CACHE_TAG, "max");
  });

  it("Deve rejeitar dados inválidos", async () => {
    sessionMock.mockResolvedValue(admin);
    expect((await adminCreatePost({})).success).toBe(false);
  });
});

describe("Dado o adminUpdatePost", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect((await adminUpdatePost(MISSING_ID, { title: "x" })).success).toBe(
      false,
    );
  });

  it("Deve retornar erro ao atualizar id inexistente", async () => {
    sessionMock.mockResolvedValue(admin);
    expect(await adminUpdatePost(MISSING_ID, { title: "x" })).toEqual({
      success: false,
      error: "Post não encontrado",
    });
  });
});

describe("Dado o adminDeletePost", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect((await adminDeletePost(MISSING_ID)).success).toBe(false);
  });

  it("Deve retornar erro ao remover id inexistente", async () => {
    sessionMock.mockResolvedValue(admin);
    expect(await adminDeletePost(MISSING_ID)).toEqual({
      success: false,
      error: "Post não encontrado",
    });
  });
});

describe("Dado o ciclo de vida completo (admin)", () => {
  it("Deve atualizar e remover um post existente quando admin", async () => {
    // Arrange
    sessionMock.mockResolvedValue(admin);
    await adminCreatePost({ ...validInput, slug: "admin-lifecycle" });
    const created = await getPostRepository().findBySlug("admin-lifecycle");

    // Act & Assert
    expect(await adminUpdatePost(created?.id ?? "", { title: "Novo" })).toEqual(
      {
        success: true,
      },
    );
    expect(await adminDeletePost(created?.id ?? "")).toEqual({ success: true });
  });
});
