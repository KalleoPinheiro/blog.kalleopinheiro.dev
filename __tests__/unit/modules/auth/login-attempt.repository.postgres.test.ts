import { eq, gte } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PostgresLoginAttemptRepository } from "@/modules/auth/data/login-attempt.repository";
import type { Database } from "@/modules/shared/database/client";
import { loginAttempts } from "@/modules/shared/database/schema/login-attempts";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn(actual.eq), gte: vi.fn(actual.gte) };
});

const EMAIL = "admin@blog.dev";

interface Calls {
  fromTable?: unknown;
  insertTable?: unknown;
  insertValues?: Record<string, unknown>;
  deleteTable?: unknown;
}

function spyDb(countValue: number): { db: Database; calls: Calls } {
  const calls: Calls = {};
  const db = {
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        return { where: () => Promise.resolve([{ value: countValue }]) };
      },
    }),
    insert: (table: unknown) => {
      calls.insertTable = table;
      return {
        values: (value: Record<string, unknown>) => {
          calls.insertValues = value;
          return Promise.resolve();
        },
      };
    },
    delete: (table: unknown) => {
      calls.deleteTable = table;
      return { where: () => Promise.resolve() };
    },
  } as unknown as Database;
  return { db, calls };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
  vi.mocked(gte).mockClear();
});

describe("Dado o PostgresLoginAttemptRepository", () => {
  it("Deve contar filtrando por identifier quando created_at é maior ou igual a since", async () => {
    const { db, calls } = spyDb(3);
    const since = new Date("2026-06-20T00:00:00.000Z");

    const total = await new PostgresLoginAttemptRepository(db).countSince(
      EMAIL,
      since,
    );

    expect(calls.fromTable).toBe(loginAttempts);
    expect(eq).toHaveBeenCalledWith(loginAttempts.identifier, EMAIL);
    expect(gte).toHaveBeenCalledWith(loginAttempts.createdAt, since);
    expect(total).toBe(3);
  });

  it("Deve retornar 0 quando o count não traz linhas", async () => {
    const db = {
      select: () => ({ from: () => ({ where: () => Promise.resolve([]) }) }),
    } as unknown as Database;
    expect(
      await new PostgresLoginAttemptRepository(db).countSince(
        EMAIL,
        new Date(),
      ),
    ).toBe(0);
  });

  it("Deve inserir uma tentativa quando um identifier é informado", async () => {
    const { db, calls } = spyDb(0);
    await new PostgresLoginAttemptRepository(db).record(EMAIL);
    expect(calls.insertTable).toBe(loginAttempts);
    expect(calls.insertValues).toEqual({ identifier: EMAIL });
  });

  it("Deve deletar as tentativas do identifier quando limpa por ele", async () => {
    const { db, calls } = spyDb(0);
    await new PostgresLoginAttemptRepository(db).clear(EMAIL);
    expect(calls.deleteTable).toBe(loginAttempts);
    expect(eq).toHaveBeenCalledWith(loginAttempts.identifier, EMAIL);
  });
});
