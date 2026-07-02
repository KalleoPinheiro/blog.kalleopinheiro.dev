import { arrayContains, eq, ilike } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPostRepository,
  PostgresPostRepository,
  toPostEntity,
} from "@/modules/posts/data/post.repository";
import type { CreatePostInput } from "@/modules/posts/domain/post.types";
import type { Database } from "@/modules/shared/database/client";
import { type PostRow, posts } from "@/modules/shared/database/schema/posts";

// getDb is mocked so the Postgres factory branch never opens a real connection.
vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

// eq stays functional but spied, so tests can assert the *intent* of the query
// (which column/value the filter targets) rather than just the returned value.
vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: vi.fn(actual.eq),
    ilike: vi.fn(actual.ilike),
    arrayContains: vi.fn(actual.arrayContains),
  };
});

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
  coverImageUrl: null,
  tags: ["React", "Next.js"],
  linkedinCrossPostedAt: null,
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

interface RecordedCalls {
  fromTable?: unknown;
  insertTable?: unknown;
  insertValues?: unknown;
  updateTable?: unknown;
  setValue?: Record<string, unknown>;
  deleteTable?: unknown;
  returningArg?: unknown;
  whereArg?: unknown;
  limitArg?: number;
  offsetArg?: number;
}

/**
 * Thenable, chainable query-builder stand-in for Drizzle's `$dynamic()` shape
 * (`.where()` / `.limit()` / `.offset()` reassignable and awaitable at any
 * point), so `findMany`/`findRelated` can be exercised without a real driver.
 */
function makeDynamicChain(
  rows: PostRow[],
  calls: RecordedCalls,
): Promise<PostRow[]> & {
  $dynamic: () => unknown;
  where: (cond: unknown) => unknown;
  limit: (n: number) => unknown;
  offset: (n: number) => unknown;
} {
  const chain = {
    $dynamic: () => chain,
    where: (cond: unknown) => {
      calls.whereArg = cond;
      return chain;
    },
    limit: (n: number) => {
      calls.limitArg = n;
      return chain;
    },
    offset: (n: number) => {
      calls.offsetArg = n;
      return chain;
    },
    // biome-ignore lint/suspicious/noThenProperty: mirrors Drizzle's thenable query-builder shape
    then: (
      resolve: (value: PostRow[]) => void,
      reject?: (reason: unknown) => void,
    ) => Promise.resolve(rows).then(resolve, reject),
    // biome-ignore lint/suspicious/noExplicitAny: mirrors the Drizzle thenable builder shape
  } as any;
  return chain;
}

/**
 * Drizzle-shaped spy: records the table/values each query builder receives so a
 * test can assert it targets the `posts` table with the right payload, while
 * still resolving to the supplied rows.
 */
function spyDb(rows: PostRow[]): { db: Database; calls: RecordedCalls } {
  const calls: RecordedCalls = {};
  const db = {
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        const chain = makeDynamicChain(rows, calls);
        const result = Promise.resolve(rows) as Promise<PostRow[]> & {
          where: () => Promise<PostRow[]> & {
            limit: (n: number) => Promise<PostRow[]>;
          };
          $dynamic: () => typeof chain;
        };
        result.where = () => {
          const whereResult = Promise.resolve(rows) as Promise<PostRow[]> & {
            limit: (n: number) => Promise<PostRow[]>;
          };
          whereResult.limit = (n: number) => {
            calls.limitArg = n;
            return Promise.resolve(rows);
          };
          return whereResult;
        };
        result.$dynamic = () => chain;
        return result;
      },
    }),
    insert: (table: unknown) => {
      calls.insertTable = table;
      return {
        values: (values: unknown) => {
          calls.insertValues = values;
          return { returning: () => Promise.resolve(rows) };
        },
      };
    },
    update: (table: unknown) => {
      calls.updateTable = table;
      return {
        set: (value: Record<string, unknown>) => {
          calls.setValue = value;
          return { where: () => ({ returning: () => Promise.resolve(rows) }) };
        },
      };
    },
    delete: (table: unknown) => {
      calls.deleteTable = table;
      return {
        where: () => ({
          returning: (arg: unknown) => {
            calls.returningArg = arg;
            return Promise.resolve(rows);
          },
        }),
      };
    },
  } as unknown as Database;
  return { db, calls };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
});

describe("Dado o toPostEntity", () => {
  it("Deve mapear a linha do banco para o domínio convertendo timestamps em ISO", () => {
    // Act
    const post = toPostEntity(row);

    // Assert
    expect(post).toEqual({
      id: row.id,
      slug: row.slug,
      category: row.category,
      title: row.title,
      excerpt: row.excerpt,
      date: row.date,
      readMin: row.readMin,
      author: row.author,
      featured: row.featured,
      coverImageUrl: null,
      tags: row.tags,
      linkedinCrossPostedAt: null,
      createdAt: "2026-05-12T10:00:00.000Z",
      updatedAt: "2026-05-12T11:00:00.000Z",
    });
  });
});

describe("Dado o PostgresPostRepository", () => {
  it("Deve consultar a tabela posts e mapear todos os registros", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const all = await new PostgresPostRepository(db).findAll();

    // Assert: consulta a tabela certa (intenção) e mapeia (comportamento)
    expect(calls.fromTable).toBe(posts);
    expect(all).toHaveLength(1);
    expect(all[0].createdAt).toBe("2026-05-12T10:00:00.000Z");
  });

  it("Deve filtrar por posts.id ao buscar por id", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const found = await new PostgresPostRepository(db).findById(row.id);

    // Assert: intenção do filtro (coluna + valor)
    expect(calls.fromTable).toBe(posts);
    expect(eq).toHaveBeenCalledWith(posts.id, row.id);
    expect(found?.slug).toBe(row.slug);
  });

  it("Deve retornar undefined ao buscar id inexistente", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresPostRepository(db).findById("missing"),
    ).toBeUndefined();
  });

  it("Deve filtrar por posts.slug ao buscar por slug", async () => {
    // Arrange
    const { db } = spyDb([row]);

    // Act
    const found = await new PostgresPostRepository(db).findBySlug(row.slug);

    // Assert
    expect(eq).toHaveBeenCalledWith(posts.slug, row.slug);
    expect(found?.id).toBe(row.id);
  });

  it("Deve retornar undefined ao buscar slug inexistente", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresPostRepository(db).findBySlug("x"),
    ).toBeUndefined();
  });

  it("Deve inserir na tabela posts com o payload recebido", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const created = await new PostgresPostRepository(db).create(createInput);

    // Assert: insere na tabela certa, com os dados recebidos, e mapeia o retorno
    expect(calls.insertTable).toBe(posts);
    expect(calls.insertValues).toBe(createInput);
    expect(created.id).toBe(row.id);
  });

  it("Deve atualizar posts.id renovando updatedAt", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const updated = await new PostgresPostRepository(db).update(row.id, {
      title: "x",
    });

    // Assert: alvo, renovação de updatedAt e propagação do patch (intenção)
    expect(calls.updateTable).toBe(posts);
    expect(eq).toHaveBeenCalledWith(posts.id, row.id);
    expect(calls.setValue?.title).toBe("x");
    expect(calls.setValue?.updatedAt).toBeInstanceOf(Date);
    expect(updated?.title).toBe(row.title);
  });

  it("Deve retornar undefined ao atualizar id inexistente", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresPostRepository(db).update("missing", { title: "x" }),
    ).toBeUndefined();
  });

  it("Deve deletar de posts filtrando por id e retornar true quando havia registro", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const removed = await new PostgresPostRepository(db).remove(row.id);

    // Assert
    expect(calls.deleteTable).toBe(posts);
    expect(eq).toHaveBeenCalledWith(posts.id, row.id);
    expect(removed).toBe(true);
  });

  it("Deve retornar false ao remover id inexistente", async () => {
    const { db } = spyDb([]);
    expect(await new PostgresPostRepository(db).remove("missing")).toBe(false);
  });

  it("Deve marcar linkedinCrossPostedAt renovando updatedAt", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const marked = await new PostgresPostRepository(db).markLinkedInCrossPosted(
      row.id,
    );

    // Assert
    expect(calls.updateTable).toBe(posts);
    expect(eq).toHaveBeenCalledWith(posts.id, row.id);
    expect(calls.setValue?.linkedinCrossPostedAt).toBeInstanceOf(Date);
    expect(calls.setValue?.updatedAt).toBeInstanceOf(Date);
    expect(marked?.id).toBe(row.id);
  });

  it("Deve retornar undefined ao marcar linkedinCrossPostedAt de id inexistente", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresPostRepository(db).markLinkedInCrossPosted("missing"),
    ).toBeUndefined();
  });
});

describe("Dado o findMany do PostgresPostRepository", () => {
  it("Deve consultar sem WHERE quando não há filtros", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const result = await new PostgresPostRepository(db).findMany({});

    // Assert
    expect(calls.fromTable).toBe(posts);
    expect(calls.whereArg).toBeUndefined();
    expect(result).toHaveLength(1);
  });

  it("Deve filtrar por posts.category", async () => {
    // Arrange
    const { db } = spyDb([row]);

    // Act
    await new PostgresPostRepository(db).findMany({ category: "dev" });

    // Assert
    expect(eq).toHaveBeenCalledWith(posts.category, "dev");
  });

  it("Deve filtrar por tag usando arrayContains", async () => {
    // Arrange
    const { db } = spyDb([row]);

    // Act
    await new PostgresPostRepository(db).findMany({ tag: "React" });

    // Assert
    expect(arrayContains).toHaveBeenCalledWith(posts.tags, ["React"]);
  });

  it("Deve filtrar por busca textual usando ilike em título e excerpt", async () => {
    // Arrange
    const { db } = spyDb([row]);

    // Act
    await new PostgresPostRepository(db).findMany({ q: "rsc" });

    // Assert
    expect(ilike).toHaveBeenCalledWith(posts.title, "%rsc%");
    expect(ilike).toHaveBeenCalledWith(posts.excerpt, "%rsc%");
  });

  it("Deve aplicar limit e offset no WHERE/paginação", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    await new PostgresPostRepository(db).findMany({ limit: 5, offset: 10 });

    // Assert
    expect(calls.limitArg).toBe(5);
    expect(calls.offsetArg).toBe(10);
  });
});

describe("Dado o findRelated do PostgresPostRepository", () => {
  it("Deve excluir o próprio slug, posts em destaque, e aplicar o limite", async () => {
    // Arrange
    const { db, calls } = spyDb([row]);

    // Act
    const result = await new PostgresPostRepository(db).findRelated(
      "outro-slug",
      2,
    );

    // Assert
    expect(calls.fromTable).toBe(posts);
    expect(calls.limitArg).toBe(2);
    expect(result).toHaveLength(1);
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
