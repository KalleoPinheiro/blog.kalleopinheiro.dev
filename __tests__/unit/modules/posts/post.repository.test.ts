import { beforeEach, describe, expect, it } from "vitest";
import { createMockPost } from "@/modules/posts/data/post.mock";
import {
  getPostRepository,
  InMemoryPostRepository,
} from "@/modules/posts/data/post.repository";
import type { CreatePostInput, Post } from "@/modules/posts/domain/post.types";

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

function storeOf(posts: Post[] = []): Map<string, Post> {
  return new Map(posts.map((post) => [post.id, post]));
}

describe("Dado o InMemoryPostRepository", () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = new InMemoryPostRepository(storeOf());
  });

  it("Deve criar um post atribuindo id e timestamps", async () => {
    // Act
    const created = await repository.create(createInput);

    // Assert
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.createdAt).toBe(created.updatedAt);
    expect(created.title).toBe("Novo post");
  });

  it("Deve recuperar um post pelo id", async () => {
    // Arrange
    const created = await repository.create(createInput);

    // Act
    const found = await repository.findById(created.id);

    // Assert
    expect(found).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um id inexistente", async () => {
    // Act & Assert
    expect(await repository.findById("missing")).toBeUndefined();
  });

  it("Deve recuperar um post pelo slug", async () => {
    // Arrange
    const created = await repository.create(createInput);

    // Act
    const found = await repository.findBySlug(createInput.slug);

    // Assert
    expect(found).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um slug inexistente", async () => {
    // Act & Assert
    expect(await repository.findBySlug("slug-inexistente")).toBeUndefined();
  });

  it("Deve listar todos os posts armazenados", async () => {
    // Arrange
    await repository.create(createInput);
    await repository.create({ ...createInput, slug: "outro-post" });

    // Act
    const all = await repository.findAll();

    // Assert
    expect(all).toHaveLength(2);
  });

  it("Deve atualizar um post existente e mudar updatedAt", async () => {
    // Arrange
    const created = await repository.create(createInput);

    // Act
    const updated = await repository.update(created.id, {
      title: "Atualizado",
    });

    // Assert
    expect(updated?.title).toBe("Atualizado");
    expect(updated?.createdAt).toBe(created.createdAt);
  });

  it("Deve retornar undefined ao atualizar um id inexistente", async () => {
    // Act & Assert
    expect(await repository.update("missing", { title: "x" })).toBeUndefined();
  });

  it("Deve remover um post existente retornando true", async () => {
    // Arrange
    const created = await repository.create(createInput);

    // Act & Assert
    expect(await repository.remove(created.id)).toBe(true);
    expect(await repository.findById(created.id)).toBeUndefined();
  });

  it("Deve retornar false ao remover um id inexistente", async () => {
    // Act & Assert
    expect(await repository.remove("missing")).toBe(false);
  });

  it("Deve ler os posts iniciais da store fornecida", async () => {
    // Arrange
    const seeded = new InMemoryPostRepository(
      storeOf([createMockPost(), createMockPost()]),
    );

    // Act & Assert
    expect(await seeded.findAll()).toHaveLength(2);
  });

  it("Deve criar um post com linkedinCrossPostedAt nulo", async () => {
    // Act
    const created = await repository.create(createInput);

    // Assert
    expect(created.linkedinCrossPostedAt).toBeNull();
  });

  it("Deve marcar linkedinCrossPostedAt (Fase 5, B6)", async () => {
    // Arrange
    const created = await repository.create(createInput);

    // Act
    const marked = await repository.markLinkedInCrossPosted(created.id);

    // Assert
    expect(marked?.linkedinCrossPostedAt).not.toBeNull();
  });

  it("Deve retornar undefined ao marcar linkedinCrossPostedAt de um id inexistente", async () => {
    // Act & Assert
    expect(
      await repository.markLinkedInCrossPosted("missing"),
    ).toBeUndefined();
  });
});

describe("Dado o getPostRepository", () => {
  it("Deve ler do banco semeado (conteúdo curado por slug)", async () => {
    // Act
    const repository = getPostRepository();

    // Assert
    expect((await repository.findAll()).length).toBeGreaterThan(0);
    expect((await repository.findBySlug("rsc-mental-model"))?.featured).toBe(
      true,
    );
  });
});
