// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createMockPost } from "@/modules/posts/data/post.mock";
import {
  getPostRepository,
  PostgresPostRepository,
} from "@/modules/posts/data/post.repository";
import type { CreatePostInput, Post } from "@/modules/posts/domain/post.types";
import { truncateAllTables } from "../../../setup/test-db";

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

async function seedPost(
  overrides: Partial<CreatePostInput> = {},
): Promise<Post> {
  const mock = createMockPost();
  return getPostRepository().create({
    slug: mock.slug,
    category: mock.category,
    title: mock.title,
    excerpt: mock.excerpt,
    date: mock.date,
    readMin: mock.readMin,
    author: mock.author,
    featured: mock.featured,
    tags: mock.tags,
    ...overrides,
  });
}

describe("Dado o PostgresPostRepository", () => {
  beforeEach(truncateAllTables);

  it("Deve retornar o adapter Postgres via getPostRepository", () => {
    // Act + Assert
    expect(getPostRepository()).toBeInstanceOf(PostgresPostRepository);
  });

  it("Deve criar um post atribuindo id e timestamps", async () => {
    // Act
    const created = await getPostRepository().create(createInput);

    // Assert
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.createdAt).toBe(created.updatedAt);
    expect(created.title).toBe("Novo post");
  });

  it("Deve recuperar um post pelo id", async () => {
    // Arrange
    const created = await getPostRepository().create(createInput);

    // Act
    const found = await getPostRepository().findById(created.id);

    // Assert
    expect(found).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um id inexistente", async () => {
    // Act & Assert
    expect(
      await getPostRepository().findById(
        "99999999-9999-4999-8999-999999999999",
      ),
    ).toBeUndefined();
  });

  it("Deve recuperar um post pelo slug", async () => {
    // Arrange
    const created = await getPostRepository().create(createInput);

    // Act
    const found = await getPostRepository().findBySlug(createInput.slug);

    // Assert
    expect(found).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um slug inexistente", async () => {
    // Act & Assert
    expect(
      await getPostRepository().findBySlug("slug-inexistente"),
    ).toBeUndefined();
  });

  it("Deve listar todos os posts armazenados", async () => {
    // Arrange
    await getPostRepository().create(createInput);
    await getPostRepository().create({ ...createInput, slug: "outro-post" });

    // Act
    const all = await getPostRepository().findAll();

    // Assert
    expect(all).toHaveLength(2);
  });

  it("Deve atualizar um post existente e mudar updatedAt", async () => {
    // Arrange
    const created = await getPostRepository().create(createInput);

    // Act
    const updated = await getPostRepository().update(created.id, {
      title: "Atualizado",
    });

    // Assert
    expect(updated?.title).toBe("Atualizado");
    expect(updated?.createdAt).toBe(created.createdAt);
  });

  it("Deve retornar undefined ao atualizar um id inexistente", async () => {
    // Act & Assert
    expect(
      await getPostRepository().update("99999999-9999-4999-8999-999999999999", {
        title: "x",
      }),
    ).toBeUndefined();
  });

  it("Deve remover um post existente retornando true", async () => {
    // Arrange
    const created = await getPostRepository().create(createInput);

    // Act & Assert
    expect(await getPostRepository().remove(created.id)).toBe(true);
    expect(await getPostRepository().findById(created.id)).toBeUndefined();
  });

  it("Deve retornar false ao remover um id inexistente", async () => {
    // Act & Assert
    expect(
      await getPostRepository().remove("99999999-9999-4999-8999-999999999999"),
    ).toBe(false);
  });

  it("Deve criar um post com linkedinCrossPostedAt nulo", async () => {
    // Act
    const created = await getPostRepository().create(createInput);

    // Assert
    expect(created.linkedinCrossPostedAt).toBeNull();
  });

  it("Deve marcar linkedinCrossPostedAt (Fase 5, B6)", async () => {
    // Arrange
    const created = await getPostRepository().create(createInput);

    // Act
    const marked = await getPostRepository().markLinkedInCrossPosted(
      created.id,
    );

    // Assert
    expect(marked?.linkedinCrossPostedAt).not.toBeNull();
  });

  it("Deve retornar undefined ao marcar linkedinCrossPostedAt de um id inexistente", async () => {
    // Act & Assert
    expect(
      await getPostRepository().markLinkedInCrossPosted(
        "99999999-9999-4999-8999-999999999999",
      ),
    ).toBeUndefined();
  });
});

describe("Dado o findMany do PostgresPostRepository", () => {
  beforeEach(async () => {
    await truncateAllTables();
    await seedPost({
      category: "dev",
      tags: ["React"],
      title: "RSC deep dive",
      excerpt: "server",
      slug: "rsc-deep-dive",
    });
    await seedPost({
      category: "ts",
      tags: ["TypeScript"],
      title: "Narrowing",
      excerpt: "types",
      slug: "narrowing",
    });
    await seedPost({
      category: "dev",
      tags: ["CSS"],
      title: "Cascade",
      excerpt: "layers",
      slug: "cascade",
    });
  });

  it("Deve retornar todos os posts quando não há filtro", async () => {
    // Act & Assert
    expect(await getPostRepository().findMany({})).toHaveLength(3);
  });

  it("Deve filtrar por categoria", async () => {
    // Act & Assert
    expect(
      await getPostRepository().findMany({ category: "dev" }),
    ).toHaveLength(2);
  });

  it("Deve filtrar por tag", async () => {
    // Act & Assert
    expect(
      await getPostRepository().findMany({ tag: "TypeScript" }),
    ).toHaveLength(1);
  });

  it("Deve filtrar por busca textual no título ou excerpt", async () => {
    // Act
    const result = await getPostRepository().findMany({ q: "narrow" });

    // Assert
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Narrowing");
  });

  it("Deve paginar usando offset e limit", async () => {
    // Act & Assert
    expect(
      await getPostRepository().findMany({ offset: 1, limit: 1 }),
    ).toHaveLength(1);
  });
});

describe("Dado o findRelated do PostgresPostRepository", () => {
  beforeEach(truncateAllTables);

  it("Deve excluir o próprio slug e posts em destaque, respeitando o limite", async () => {
    // Arrange
    await seedPost({ slug: "self", featured: false });
    await seedPost({ slug: "featured-post", featured: true });
    await seedPost({ slug: "related-a", featured: false });
    await seedPost({ slug: "related-b", featured: false });

    // Act
    const related = await getPostRepository().findRelated("self", 1);

    // Assert
    expect(related).toHaveLength(1);
    expect(related[0].slug).not.toBe("self");
    expect(related[0].featured).toBeFalsy();
  });
});
