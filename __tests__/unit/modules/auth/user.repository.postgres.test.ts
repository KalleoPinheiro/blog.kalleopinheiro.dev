import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getUserRepository,
  PostgresUserRepository,
  toUserEntity,
} from "@/modules/auth/data/user.repository";
import type { Database } from "@/modules/shared/database/client";
import type { UserRow } from "@/modules/shared/database/schema/users";

// getDb is mocked so the Postgres factory branch never opens a real connection.
vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

const row: UserRow = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin",
  passwordHash: "hash",
};

function fakeDb(rows: UserRow[]): Database {
  return {
    select: () => ({ from: () => ({ where: () => Promise.resolve(rows) }) }),
  } as unknown as Database;
}

describe("Dado o toUserEntity", () => {
  it("Deve mapear a linha do banco para o domínio User", () => {
    expect(toUserEntity(row)).toEqual(row);
  });
});

describe("Dado o PostgresUserRepository", () => {
  it("Deve encontrar um usuário por e-mail", async () => {
    expect(
      (await new PostgresUserRepository(fakeDb([row])).findByEmail(row.email))
        ?.role,
    ).toBe("admin");
  });

  it("Deve retornar undefined para e-mail inexistente", async () => {
    expect(
      await new PostgresUserRepository(fakeDb([])).findByEmail("x@x.com"),
    ).toBeUndefined();
  });

  it("Deve encontrar um usuário por id", async () => {
    expect(
      (await new PostgresUserRepository(fakeDb([row])).findById(row.id))?.email,
    ).toBe(row.email);
  });

  it("Deve retornar undefined para id inexistente", async () => {
    expect(
      await new PostgresUserRepository(fakeDb([])).findById("missing"),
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
