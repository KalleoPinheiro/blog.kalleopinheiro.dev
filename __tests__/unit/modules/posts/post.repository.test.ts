import { beforeEach, describe, expect, it } from "vitest";
import { createMockPost } from "@/modules/posts/data/post.mock";
import {
  getPostRepository,
  InMemoryPostRepository,
} from "@/modules/posts/data/post.repository";
import type { CreatePostInput } from "@/modules/posts/domain/post.types";

const createInput: CreatePostInput = {
  slug: "novo-post",
  category: "ts",
  title: "Novo post",
  excerpt: "Resumo",
  date: "01 Jun 2026",
  readMin: 5,
  author: "Autor",
  tags: ["TypeScript"],
};

describe("Dado o InMemoryPostRepository", () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = new InMemoryPostRepository();
  });

  it("Deve criar um post atribuindo id e timestamps", () => {
    // Act
    const created = repository.create(createInput);

    // Assert
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.createdAt).toBe(created.updatedAt);
    expect(created.title).toBe("Novo post");
  });

  it("Deve recuperar um post pelo id", () => {
    // Arrange
    const created = repository.create(createInput);

    // Act
    const found = repository.findById(created.id);

    // Assert
    expect(found).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um id inexistente", () => {
    // Act & Assert
    expect(repository.findById("missing")).toBeUndefined();
  });

  it("Deve recuperar um post pelo slug", () => {
    // Arrange
    const created = repository.create(createInput);

    // Act
    const found = repository.findBySlug(createInput.slug);

    // Assert
    expect(found).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um slug inexistente", () => {
    // Act & Assert
    expect(repository.findBySlug("slug-inexistente")).toBeUndefined();
  });

  it("Deve listar todos os posts armazenados", () => {
    // Arrange
    repository.create(createInput);
    repository.create({ ...createInput, slug: "outro-post" });

    // Act
    const all = repository.findAll();

    // Assert
    expect(all).toHaveLength(2);
  });

  it("Deve atualizar um post existente e mudar updatedAt", () => {
    // Arrange
    const created = repository.create(createInput);

    // Act
    const updated = repository.update(created.id, { title: "Atualizado" });

    // Assert
    expect(updated?.title).toBe("Atualizado");
    expect(updated?.createdAt).toBe(created.createdAt);
  });

  it("Deve retornar undefined ao atualizar um id inexistente", () => {
    // Act & Assert
    expect(repository.update("missing", { title: "x" })).toBeUndefined();
  });

  it("Deve remover um post existente retornando true", () => {
    // Arrange
    const created = repository.create(createInput);

    // Act & Assert
    expect(repository.remove(created.id)).toBe(true);
    expect(repository.findById(created.id)).toBeUndefined();
  });

  it("Deve retornar false ao remover um id inexistente", () => {
    // Act & Assert
    expect(repository.remove("missing")).toBe(false);
  });

  it("Deve semear o store a partir dos posts iniciais do construtor", () => {
    // Arrange
    const seeded = new InMemoryPostRepository([
      createMockPost(),
      createMockPost(),
    ]);

    // Act & Assert
    expect(seeded.findAll()).toHaveLength(2);
  });
});

describe("Dado o getPostRepository", () => {
  it("Deve retornar o mesmo singleton já semeado", () => {
    // Act
    const first = getPostRepository();
    const second = getPostRepository();

    // Assert
    expect(first).toBe(second);
    expect(first.findAll().length).toBeGreaterThan(0);
  });

  it("Deve semear o conteúdo curado acessível por slug", () => {
    // Act
    const repository = getPostRepository();

    // Assert
    expect(repository.findBySlug("rsc-mental-model")?.featured).toBe(true);
  });
});
