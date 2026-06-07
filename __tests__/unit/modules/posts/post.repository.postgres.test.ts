import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPostRepository,
  PostgresPostRepository,
  toPostEntity,
} from "@/modules/posts/data/post.repository";
import type { CreatePostInput } from "@/modules/posts/domain/post.types";
import type { Database } from "@/modules/shared/database/client";
import type { PostRow } from "@/modules/shared/database/schema/posts";

// getDb is mocked so the Postgres factory branch never opens a real connection.
vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

const row: PostRow = {
  id: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
  slug: "rsc-mental-model",
  category: "dev",
  title: "Título",
  excerpt: "Resumo",
  date: "12 Mai 2026",
  readMin: 11,
  author: "Kalleo Pinheiro",
  featured: true,
  tags: ["React", "Next.js"],
  createdAt: new Date("2026-05-12T10:00:00.000Z"),
  updatedAt: new Date("2026-05-12T11:00:00.000Z"),
};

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

/** Minimal Drizzle-shaped fake: every query resolves to the supplied rows. */
function fakeDb(rows: PostRow[]): Database {
  const select = () => {
    const result = Promise.resolve(rows) as Promise<PostRow[]> & {
      where: () => Promise<PostRow[]>;
    };
    result.where = () => Promise.resolve(rows);
    return result;
  };
  return {
    select: () => ({ from: select }),
    insert: () => ({
      values: () => ({ returning: () => Promise.resolve(rows) }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({ returning: () => Promise.resolve(rows) }),
      }),
    }),
    delete: () => ({
      where: () => ({ returning: () => Promise.resolve(rows) }),
    }),
  } as unknown as Database;
}

describe("Dado o toPostEntity", () => {
  it("Deve mapear a linha do banco para o domínio convertendo timestamps em ISO", () => {
    // Act
    const post = toPostEntity(row);

    // Assert
    expect(post.createdAt).toBe("2026-05-12T10:00:00.000Z");
    expect(post.updatedAt).toBe("2026-05-12T11:00:00.000Z");
    expect(post.slug).toBe("rsc-mental-model");
    expect(post.tags).toEqual(["React", "Next.js"]);
  });
});

describe("Dado o PostgresPostRepository", () => {
  it("Deve listar todos os posts mapeados", async () => {
    // Act
    const all = await new PostgresPostRepository(fakeDb([row])).findAll();

    // Assert
    expect(all).toHaveLength(1);
    expect(all[0].createdAt).toBe("2026-05-12T10:00:00.000Z");
  });

  it("Deve recuperar um post pelo id", async () => {
    expect(
      (await new PostgresPostRepository(fakeDb([row])).findById(row.id))?.slug,
    ).toBe(row.slug);
  });

  it("Deve retornar undefined ao buscar id inexistente", async () => {
    expect(
      await new PostgresPostRepository(fakeDb([])).findById("missing"),
    ).toBeUndefined();
  });

  it("Deve recuperar um post pelo slug", async () => {
    expect(
      (await new PostgresPostRepository(fakeDb([row])).findBySlug(row.slug))
        ?.id,
    ).toBe(row.id);
  });

  it("Deve retornar undefined ao buscar slug inexistente", async () => {
    expect(
      await new PostgresPostRepository(fakeDb([])).findBySlug("x"),
    ).toBeUndefined();
  });

  it("Deve criar um post e retornar a entidade mapeada", async () => {
    expect(
      (await new PostgresPostRepository(fakeDb([row])).create(createInput)).id,
    ).toBe(row.id);
  });

  it("Deve atualizar um post existente", async () => {
    expect(
      (
        await new PostgresPostRepository(fakeDb([row])).update(row.id, {
          title: "x",
        })
      )?.title,
    ).toBe(row.title);
  });

  it("Deve retornar undefined ao atualizar id inexistente", async () => {
    expect(
      await new PostgresPostRepository(fakeDb([])).update("missing", {
        title: "x",
      }),
    ).toBeUndefined();
  });

  it("Deve remover um post existente retornando true", async () => {
    expect(await new PostgresPostRepository(fakeDb([row])).remove(row.id)).toBe(
      true,
    );
  });

  it("Deve retornar false ao remover id inexistente", async () => {
    expect(await new PostgresPostRepository(fakeDb([])).remove("missing")).toBe(
      false,
    );
  });
});

describe("Dado o getPostRepository com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");

    // Act + Assert
    expect(getPostRepository()).toBeInstanceOf(PostgresPostRepository);
  });
});
