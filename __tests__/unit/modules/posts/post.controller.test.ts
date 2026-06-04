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
import type { CreatePostInput, Post } from "@/modules/posts/domain/post.types";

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

function storeOf(posts: Post[]): Map<string, Post> {
  return new Map(posts.map((post) => [post.id, post]));
}

function buildRepository() {
  return new InMemoryPostRepository(
    storeOf([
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
    ]),
  );
}

describe("Dado o listPosts", () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = buildRepository();
  });

  it("Deve retornar todos os posts quando não há filtro", async () => {
    expect(await listPosts(repository, {})).toHaveLength(3);
  });

  it("Deve filtrar por categoria", async () => {
    expect(await listPosts(repository, { category: "dev" })).toHaveLength(2);
  });

  it("Deve filtrar por tag", async () => {
    expect(await listPosts(repository, { tag: "TypeScript" })).toHaveLength(1);
  });

  it("Deve filtrar por busca textual no título ou excerpt", async () => {
    const result = await listPosts(repository, { q: "narrow" });
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Narrowing");
  });

  it("Deve paginar usando offset e limit", async () => {
    expect(await listPosts(repository, { offset: 1, limit: 1 })).toHaveLength(
      1,
    );
  });
});

describe("Dado os comandos do controller", () => {
  let repository: InMemoryPostRepository;

  beforeEach(() => {
    repository = new InMemoryPostRepository(new Map());
  });

  it("Deve criar um post delegando ao repositório", async () => {
    const created = await createPost(repository, createInput);
    expect(await getPost(repository, created.id)).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um post inexistente", async () => {
    expect(await getPost(repository, "missing")).toBeUndefined();
  });

  it("Deve recuperar um post pelo slug", async () => {
    const created = await createPost(repository, createInput);
    expect(await getPostBySlug(repository, created.slug)).toEqual(created);
  });

  it("Deve retornar undefined ao buscar um slug inexistente", async () => {
    expect(await getPostBySlug(repository, "missing-slug")).toBeUndefined();
  });

  it("Deve atualizar um post existente", async () => {
    const created = await createPost(repository, createInput);
    const updated = await updatePost(repository, created.id, {
      title: "Editado",
    });
    expect(updated?.title).toBe("Editado");
  });

  it("Deve remover um post existente", async () => {
    const created = await createPost(repository, createInput);
    expect(await removePost(repository, created.id)).toBe(true);
  });
});
