import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/posts/actions/post.actions", () => ({
  listPostsAction: vi.fn(),
  getPostAction: vi.fn(),
  createPostAction: vi.fn(),
  updatePostAction: vi.fn(),
  deletePostAction: vi.fn(),
}));

import {
  createPostAction,
  deletePostAction,
  getPostAction,
  listPostsAction,
  updatePostAction,
} from "@/modules/posts/actions/post.actions";
import { postClientService } from "@/modules/posts/services/post.client-service";

const mocks = {
  list: vi.mocked(listPostsAction),
  get: vi.mocked(getPostAction),
  create: vi.mocked(createPostAction),
  update: vi.mocked(updatePostAction),
  remove: vi.mocked(deletePostAction),
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Dado o postClientService", () => {
  it("Deve desembrulhar os dados em uma listagem bem-sucedida", async () => {
    // Arrange
    mocks.list.mockResolvedValue({ success: true, data: [] });

    // Act
    const result = await postClientService.list();

    // Assert
    expect(result).toEqual([]);
  });

  it("Deve lançar um erro quando a action falha", async () => {
    // Arrange
    mocks.get.mockResolvedValue({
      success: false,
      error: { message: "Post not found" },
    });

    // Act & Assert
    await expect(postClientService.getById("x")).rejects.toThrow(
      "Post not found",
    );
  });

  it("Deve delegar a criação à action correspondente", async () => {
    // Arrange
    const post = { id: "1" } as never;
    mocks.create.mockResolvedValue({ success: true, data: post });

    // Act
    const result = await postClientService.create({} as never);

    // Assert
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(result).toBe(post);
  });

  it("Deve delegar a atualização à action correspondente", async () => {
    // Arrange
    mocks.update.mockResolvedValue({
      success: true,
      data: { id: "1" } as never,
    });

    // Act
    await postClientService.update("1", { title: "x" });

    // Assert
    expect(mocks.update).toHaveBeenCalledWith("1", { title: "x" });
  });

  it("Deve concluir a remoção sem retorno quando bem-sucedida", async () => {
    // Arrange
    mocks.remove.mockResolvedValue({ success: true, data: null });

    // Act & Assert
    await expect(postClientService.remove("1")).resolves.toBeUndefined();
  });
});
