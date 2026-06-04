import { beforeEach, describe, expect, it } from "vitest";
import {
  createPost,
  getPost,
  getPostBySlug,
  listPosts,
  removePost,
  updatePost,
} from "@/modules/posts/api/post.controller";
import { createMockPost } from "@/modules/posts/data/post.mock";
import { InMemoryPostRepository } from "@/modules/posts/data/post.repository";
import type { CreatePostInput } from "@/modules/posts/domain/post.types";

const createInput: CreatePostInput = {
  slug: "controller-post",
  category: "dev",
  title: "Controller post",
  excerpt: "Resumo do controller",
  date: "01 Jun 2026",
  readMin: 4,
  author: "Autor",
  tags: ["React"],
};

function buildRepository() {
  return new InMemoryPostRepository([
    createMockPost({
      category: "dev",
      tags: ["React"],
      title: "RSC deep dive",
      excerpt: "server",
    }),
    createMockPost({
      category: "ts",
      tags: ["TypeScript"],
      title: "Narrowing",
      excerpt: "types",
    }),
    createMockPost({
      category: "dev",
      tags: ["CSS"],
      title: "Cascade",
      excerpt: "layers",
    }),
  ]);
}

describe("Dado o listPosts", () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = buildRepository();
  });

  it("Deve retornar todos os posts quando não há filtro", () => {
    // Act & Assert
    expect(listPosts(repository, {})).toHaveLength(3);
  });

  it("Deve filtrar por categoria", () => {
    // Act
    const result = listPosts(repository, { category: "dev" });

    // Assert
    expect(result).toHaveLength(2);
  });

  it("Deve filtrar por tag", () => {
    // Act
    const result = listPosts(repository, { tag: "TypeScript" });

    // Assert
    expect(result).toHaveLength(1);
  });

  it("Deve filtrar por busca textual no título ou excerpt", () => {
    // Act
    const result = listPosts(repository, { q: "narrow" });

    // Assert
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Narrowing");
  });

  it("Deve paginar usando offset e limit", () => {
    // Act
    const result = listPosts(repository, { offset: 1, limit: 1 });

    // Assert
    expect(result).toHaveLength(1);
  });
});

describe("Dado os comandos do controller", () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = new InMemoryPostRepository();
  });

  it("Deve criar um post delegando ao repositório", () => {
    // Act
    const created = createPost(repository, createInput);

    // Assert
    expect(getPost(repository, created.id)).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um post inexistente", () => {
    // Act & Assert
    expect(getPost(repository, "missing")).toBeUndefined();
  });

  it("Deve recuperar um post pelo slug", () => {
    // Arrange
    const created = createPost(repository, createInput);

    // Act & Assert
    expect(getPostBySlug(repository, created.slug)).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um slug inexistente", () => {
    // Act & Assert
    expect(getPostBySlug(repository, "missing-slug")).toBeUndefined();
  });

  it("Deve atualizar um post existente", () => {
    // Arrange
    const created = createPost(repository, createInput);

    // Act
    const updated = updatePost(repository, created.id, { title: "Editado" });

    // Assert
    expect(updated?.title).toBe("Editado");
  });

  it("Deve remover um post existente", () => {
    // Arrange
    const created = createPost(repository, createInput);

    // Act & Assert
    expect(removePost(repository, created.id)).toBe(true);
  });
});
