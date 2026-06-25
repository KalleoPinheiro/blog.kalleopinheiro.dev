import { and, eq, isNull, lt } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/modules/shared/database/client";
import {
  type IdempotencyKeyRow,
  idempotencyKeys,
} from "@/modules/shared/database/schema/idempotency-keys";
import {
  getIdempotencyStore,
  PostgresIdempotencyStore,
  toIdempotencyRecord,
} from "@/modules/shared/idempotency/idempotency.store";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

// eq/and/isNull stay functional but spied, so tests can assert query intent.
vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: vi.fn(actual.eq),
    and: vi.fn(actual.and),
    isNull: vi.fn(actual.isNull),
    lt: vi.fn(actual.lt),
  };
});

const KEY = "11111111-1111-1111-1111-111111111111";

const pendingRow: IdempotencyKeyRow = {
  key: KEY,
  fingerprint: "fp",
  responseStatus: null,
  responseBody: null,
  createdAt: new Date("2026-06-01T10:00:00.000Z"),
};

const finalizedRow: IdempotencyKeyRow = {
  ...pendingRow,
  responseStatus: 201,
  responseBody: { id: "1" },
};

interface Calls {
  insertTable?: unknown;
  insertValues?: Record<string, unknown>;
  updateTable?: unknown;
  setValue?: Record<string, unknown>;
  deleteTable?: unknown;
  fromTable?: unknown;
}

function spyDb(
  opts: {
    insertReturning?: IdempotencyKeyRow[];
    selectRows?: IdempotencyKeyRow[];
  } = {},
): { db: Database; calls: Calls } {
  const calls: Calls = {};
  const db = {
    insert: (table: unknown) => {
      calls.insertTable = table;
      return {
        values: (values: Record<string, unknown>) => {
          calls.insertValues = values;
          return {
            onConflictDoNothing: () => ({
              returning: () => Promise.resolve(opts.insertReturning ?? []),
            }),
          };
        },
      };
    },
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        return { where: () => Promise.resolve(opts.selectRows ?? []) };
      },
    }),
    update: (table: unknown) => {
      calls.updateTable = table;
      return {
        set: (value: Record<string, unknown>) => {
          calls.setValue = value;
          return { where: () => Promise.resolve(undefined) };
        },
      };
    },
    delete: (table: unknown) => {
      calls.deleteTable = table;
      return { where: () => Promise.resolve(undefined) };
    },
  } as unknown as Database;
  return { db, calls };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
  vi.mocked(and).mockClear();
  vi.mocked(isNull).mockClear();
  vi.mocked(lt).mockClear();
});

describe("Dado o toIdempotencyRecord", () => {
  it("Deve mapear uma reserva pendente (response undefined) quando o status é nulo", () => {
    // Act + Assert
    expect(toIdempotencyRecord(pendingRow)).toEqual({
      key: KEY,
      fingerprint: "fp",
      response: undefined,
    });
  });

  it("Deve mapear o response quando o registro está finalizado", () => {
    // Act + Assert
    expect(toIdempotencyRecord(finalizedRow)).toEqual({
      key: KEY,
      fingerprint: "fp",
      response: { status: 201, body: { id: "1" } },
    });
  });
});

describe("Dado o PostgresIdempotencyStore", () => {
  it("Deve reservar e retornar undefined quando o INSERT vence o claim", async () => {
    // Arrange
    const { db, calls } = spyDb({ insertReturning: [pendingRow] });

    // Act
    const existing = await new PostgresIdempotencyStore(db).reserve(KEY, "fp");

    // Assert
    expect(existing).toBeUndefined();
    expect(calls.insertTable).toBe(idempotencyKeys);
    expect(calls.insertValues).toEqual({ key: KEY, fingerprint: "fp" });
  });

  it("Deve retornar o registro existente quando o INSERT perde o claim", async () => {
    // Arrange
    const { db } = spyDb({ insertReturning: [], selectRows: [finalizedRow] });

    // Act
    const existing = await new PostgresIdempotencyStore(db).reserve(KEY, "fp");

    // Assert
    expect(existing).toEqual(toIdempotencyRecord(finalizedRow));
  });

  it("Deve gravar status e body ao finalizar", async () => {
    // Arrange
    const { db, calls } = spyDb();

    // Act
    await new PostgresIdempotencyStore(db).finalize(KEY, {
      status: 201,
      body: { id: "1" },
    });

    // Assert
    expect(calls.updateTable).toBe(idempotencyKeys);
    expect(calls.setValue).toEqual({
      responseStatus: 201,
      responseBody: { id: "1" },
    });
    expect(eq).toHaveBeenCalledWith(idempotencyKeys.key, KEY);
  });

  it("Deve apagar apenas reservas pendentes ao liberar", async () => {
    // Arrange
    const { db, calls } = spyDb();

    // Act
    await new PostgresIdempotencyStore(db).release(KEY);

    // Assert
    expect(calls.deleteTable).toBe(idempotencyKeys);
    expect(eq).toHaveBeenCalledWith(idempotencyKeys.key, KEY);
    expect(isNull).toHaveBeenCalledWith(idempotencyKeys.responseStatus);
  });

  it("Deve buscar por chave e mapear a linha encontrada", async () => {
    // Arrange
    const { db, calls } = spyDb({ selectRows: [finalizedRow] });

    // Act
    const found = await new PostgresIdempotencyStore(db).find(KEY);

    // Assert
    expect(calls.fromTable).toBe(idempotencyKeys);
    expect(found).toEqual(toIdempotencyRecord(finalizedRow));
  });

  it("Deve retornar undefined quando a chave não existe", async () => {
    // Arrange
    const { db } = spyDb({ selectRows: [] });

    // Act + Assert
    expect(await new PostgresIdempotencyStore(db).find(KEY)).toBeUndefined();
  });

  it("Deve apagar as linhas anteriores ao corte ao podar", async () => {
    // Arrange
    const { db, calls } = spyDb();
    const cutoff = new Date("2026-06-10T00:00:00.000Z");

    // Act
    await new PostgresIdempotencyStore(db).prune(cutoff);

    // Assert
    expect(calls.deleteTable).toBe(idempotencyKeys);
    expect(lt).toHaveBeenCalledWith(idempotencyKeys.createdAt, cutoff);
  });
});

describe("Dado o getIdempotencyStore com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");

    // Act + Assert
    expect(getIdempotencyStore()).toBeInstanceOf(PostgresIdempotencyStore);
  });
});
