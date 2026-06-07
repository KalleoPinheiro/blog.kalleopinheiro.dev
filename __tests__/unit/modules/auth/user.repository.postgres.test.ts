import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getUserRepository,
  PostgresUserRepository,
  toUserEntity,
} from "@/modules/auth/data/user.repository";
import type { Database } from "@/modules/shared/database/client";
import { type UserRow, users } from "@/modules/shared/database/schema/users";

// getDb is mocked so the Postgres factory branch never opens a real connection.
vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

// eq stays functional but spied, so tests can assert the query *intent*.
vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn(actual.eq) };
});

const row: UserRow = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin",
  passwordHash: "hash",
};

function spyDb(rows: UserRow[]): {
  db: Database;
  fromTable: { value?: unknown };
} {
  const fromTable: { value?: unknown } = {};
  const db = {
    select: () => ({
      from: (table: unknown) => {
        fromTable.value = table;
        return { where: () => Promise.resolve(rows) };
      },
    }),
  } as unknown as Database;
  return { db, fromTable };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
});

describe("Dado o toUserEntity", () => {
  it("Deve mapear a linha do banco para o domínio User", () => {
    expect(toUserEntity(row)).toEqual(row);
  });
});

describe("Dado o PostgresUserRepository", () => {
  it("Deve filtrar por users.email ao buscar por e-mail", async () => {
    // Arrange
    const { db, fromTable } = spyDb([row]);

    // Act
    const user = await new PostgresUserRepository(db).findByEmail(row.email);

    // Assert: tabela e coluna corretas (intenção)
    expect(fromTable.value).toBe(users);
    expect(eq).toHaveBeenCalledWith(users.email, row.email);
    expect(user?.role).toBe("admin");
  });

  it("Deve retornar undefined para e-mail inexistente", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresUserRepository(db).findByEmail("x@x.com"),
    ).toBeUndefined();
  });

  it("Deve filtrar por users.id ao buscar por id", async () => {
    // Arrange
    const { db, fromTable } = spyDb([row]);

    // Act
    const user = await new PostgresUserRepository(db).findById(row.id);

    // Assert
    expect(fromTable.value).toBe(users);
    expect(eq).toHaveBeenCalledWith(users.id, row.id);
    expect(user?.email).toBe(row.email);
  });

  it("Deve retornar undefined para id inexistente", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresUserRepository(db).findById("missing"),
    ).toBeUndefined();
  });
});

describe("Dado o getUserRepository com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");

    // Act + Assert
    expect(getUserRepository()).toBeInstanceOf(PostgresUserRepository);
  });
});
