import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getRawItemRepository,
  PostgresRawItemRepository,
  toRawItemEntity,
} from "@/modules/curation/data/raw-item.repository";
import type { CreateRawItemInput } from "@/modules/curation/domain/curation.types";
import type { Database } from "@/modules/shared/database/client";
import {
  type RawItemRow,
  rawItems,
} from "@/modules/shared/database/schema/raw-items";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

// eq/inArray stay functional but spied, so tests assert the query *intent*.
vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn(actual.eq), inArray: vi.fn(actual.inArray) };
});

const row: RawItemRow = {
  id: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
  sourceType: "rss",
  sourceUrl: "https://example.com/a",
  title: "Título",
  summary: null,
  publishedAt: new Date("2026-05-12T10:00:00.000Z"),
  tags: ["react"],
  status: "new",
  createdAt: new Date("2026-05-12T10:00:00.000Z"),
  updatedAt: new Date("2026-05-12T11:00:00.000Z"),
};

const input: CreateRawItemInput = {
  sourceType: "rss",
  sourceUrl: "https://example.com/a",
  title: "Título",
  summary: null,
  publishedAt: "2026-05-12T10:00:00.000Z",
  tags: ["react"],
};

interface Calls {
  fromTable?: unknown;
  insertTable?: unknown;
  insertValues?: Record<string, unknown>;
  onConflictTarget?: unknown;
  updateTable?: unknown;
  setValue?: Record<string, unknown>;
}

function spyDb(
  rows: RawItemRow[],
  options: { selectRows?: RawItemRow[] } = {},
): {
  db: Database;
  calls: Calls;
  onConflictDoNothing: ReturnType<typeof vi.fn>;
} {
  const calls: Calls = {};
  const selectRows = options.selectRows ?? rows;
  // Spy so the ingest tests can assert the UPSERT branch was actually taken.
  const onConflictDoNothing = vi.fn((target?: unknown) => {
    calls.onConflictTarget = target;
    return { returning: () => Promise.resolve(rows) };
  });
  const db = {
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        const result = Promise.resolve(selectRows) as Promise<RawItemRow[]> & {
          where: () => Promise<RawItemRow[]>;
        };
        result.where = () => Promise.resolve(selectRows);
        return result;
      },
    }),
    insert: (table: unknown) => {
      calls.insertTable = table;
      return {
        values: (values: Record<string, unknown>) => {
          calls.insertValues = values;
          return {
            returning: () => Promise.resolve(rows),
            onConflictDoNothing,
          };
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
  } as unknown as Database;
  return { db, calls, onConflictDoNothing };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
  vi.mocked(inArray).mockClear();
});

describe("Dado o toRawItemEntity", () => {
  it("Deve mapear a linha para o domínio quando há timestamps e campos nulos", () => {
    expect(toRawItemEntity(row)).toEqual({
      id: row.id,
      sourceType: "rss",
      sourceUrl: row.sourceUrl,
      title: row.title,
      summary: null,
      publishedAt: "2026-05-12T10:00:00.000Z",
      tags: ["react"],
      status: "new",
      createdAt: "2026-05-12T10:00:00.000Z",
      updatedAt: "2026-05-12T11:00:00.000Z",
    });
  });

  it("Deve mapear publishedAt para null quando a coluna é nula", () => {
    expect(
      toRawItemEntity({ ...row, publishedAt: null }).publishedAt,
    ).toBeNull();
  });
});

describe("Dado o PostgresRawItemRepository", () => {
  it("Deve inserir na tabela raw_items convertendo publishedAt para Date", async () => {
    const { db, calls } = spyDb([row]);
    await new PostgresRawItemRepository(db).create(input);
    expect(calls.insertTable).toBe(rawItems);
    expect(calls.insertValues?.publishedAt).toBeInstanceOf(Date);
  });

  it("Deve fazer UPSERT (onConflictDoNothing) no sourceUrl e mapear o item no ingest", async () => {
    const { db, calls, onConflictDoNothing } = spyDb([row]);
    const created = await new PostgresRawItemRepository(db).ingest(input);
    expect(calls.insertTable).toBe(rawItems);
    expect(calls.insertValues?.publishedAt).toBeInstanceOf(Date);
    expect(onConflictDoNothing).toHaveBeenCalled();
    expect(calls.onConflictTarget).toEqual({ target: rawItems.sourceUrl });
    expect(created?.id).toBe(row.id);
  });

  it("Deve retornar undefined no ingest quando há conflito (0 linhas)", async () => {
    const { db, onConflictDoNothing } = spyDb([]);
    expect(
      await new PostgresRawItemRepository(db).ingest(input),
    ).toBeUndefined();
    expect(onConflictDoNothing).toHaveBeenCalled();
  });

  it("Deve buscar por id filtrando raw_items.id", async () => {
    const { db, calls } = spyDb([row]);
    const found = await new PostgresRawItemRepository(db).findById(row.id);
    expect(calls.fromTable).toBe(rawItems);
    expect(eq).toHaveBeenCalledWith(rawItems.id, row.id);
    expect(found?.id).toBe(row.id);
  });

  it("Deve filtrar no banco por raw_items.status quando busca por status", async () => {
    const { db, calls } = spyDb([row]);
    const result = await new PostgresRawItemRepository(db).findByStatus(
      row.status,
    );
    expect(calls.fromTable).toBe(rawItems);
    expect(eq).toHaveBeenCalledWith(rawItems.status, row.status);
    expect(result[0]?.id).toBe(row.id);
  });

  it("Deve fazer CAS de new->queued no queue (status e froms corretos)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "queued" }]);
    const result = await new PostgresRawItemRepository(db).queue(row.id);
    expect(calls.updateTable).toBe(rawItems);
    expect(calls.setValue?.status).toBe("queued");
    expect(calls.setValue?.updatedAt).toBeInstanceOf(Date);
    expect(eq).toHaveBeenCalledWith(rawItems.id, row.id);
    expect(inArray).toHaveBeenCalledWith(rawItems.status, ["new"]);
    expect(result?.status).toBe("queued");
  });

  it("Deve fazer CAS de discard a partir de new (lendo o status real antes de aplicar)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "discarded" }], {
      selectRows: [{ ...row, status: "new" }],
    });
    const result = await new PostgresRawItemRepository(db).discard(row.id);
    expect(calls.setValue?.status).toBe("discarded");
    expect(inArray).toHaveBeenCalledWith(rawItems.status, ["new"]);
    expect(result?.status).toBe("discarded");
  });

  it("Deve fazer CAS de discard a partir de queued (lendo o status real antes de aplicar)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "discarded" }], {
      selectRows: [{ ...row, status: "queued" }],
    });
    const result = await new PostgresRawItemRepository(db).discard(row.id);
    expect(calls.setValue?.status).toBe("discarded");
    expect(inArray).toHaveBeenCalledWith(rawItems.status, ["queued"]);
    expect(result?.status).toBe("discarded");
  });

  it("Deve retornar undefined ao descartar um item inexistente", async () => {
    const { db } = spyDb([], { selectRows: [] });
    expect(
      await new PostgresRawItemRepository(db).discard(row.id),
    ).toBeUndefined();
  });

  it("Deve retornar undefined ao descartar a partir de um estado ilegal (ideated)", async () => {
    const { db, calls } = spyDb([row], {
      selectRows: [{ ...row, status: "ideated" }],
    });
    const result = await new PostgresRawItemRepository(db).discard(row.id);
    expect(result).toBeUndefined();
    // No UPDATE was attempted: the illegal-state check short-circuits before it.
    expect(calls.updateTable).toBeUndefined();
  });

  it("Deve retornar undefined quando o CAS não casa (0 linhas)", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresRawItemRepository(db).ideate(row.id),
    ).toBeUndefined();
  });
});

describe("Dado o getRawItemRepository com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");
    expect(getRawItemRepository()).toBeInstanceOf(PostgresRawItemRepository);
  });
});
