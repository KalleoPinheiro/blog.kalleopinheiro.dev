import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getDraftRepository,
  PostgresDraftRepository,
  toDraftEntity,
} from "@/modules/curation/data/draft.repository";
import type { CreateDraftInput } from "@/modules/curation/domain/curation.types";
import type { Database } from "@/modules/shared/database/client";
import { type DraftRow, drafts } from "@/modules/shared/database/schema/drafts";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn(actual.eq), inArray: vi.fn(actual.inArray) };
});

const POST_ID = "22222222-2222-4222-8222-222222222222";

const row: DraftRow = {
  id: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
  proposalId: "11111111-1111-4111-8111-111111111111",
  title: "Título",
  slug: "meu-rascunho",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
  coverImageUrl: null,
  status: "pending",
  editNotes: null,
  approvedAt: new Date("2026-05-12T10:00:00.000Z"),
  publishedPostId: null,
  createdAt: new Date("2026-05-12T10:00:00.000Z"),
  updatedAt: new Date("2026-05-12T11:00:00.000Z"),
};

const input: CreateDraftInput = {
  proposalId: row.proposalId,
  title: "Título",
  slug: "meu-rascunho",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
};

interface Calls {
  fromTable?: unknown;
  insertTable?: unknown;
  setValue?: Record<string, unknown>;
}

function spyDb(rows: DraftRow[]): { db: Database; calls: Calls } {
  const calls: Calls = {};
  const db = {
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        const result = Promise.resolve(rows) as Promise<DraftRow[]> & {
          where: () => Promise<DraftRow[]>;
        };
        result.where = () => Promise.resolve(rows);
        return result;
      },
    }),
    insert: (table: unknown) => {
      calls.insertTable = table;
      return { values: () => ({ returning: () => Promise.resolve(rows) }) };
    },
    update: () => ({
      set: (value: Record<string, unknown>) => {
        calls.setValue = value;
        return { where: () => ({ returning: () => Promise.resolve(rows) }) };
      },
    }),
  } as unknown as Database;
  return { db, calls };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
  vi.mocked(inArray).mockClear();
});

describe("Dado o toDraftEntity", () => {
  it("Deve converter approvedAt/timestamps em ISO quando presentes", () => {
    expect(toDraftEntity(row)).toEqual({
      id: row.id,
      proposalId: row.proposalId,
      title: "Título",
      slug: "meu-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
      coverImageUrl: null,
      status: "pending",
      editNotes: null,
      approvedAt: "2026-05-12T10:00:00.000Z",
      publishedPostId: null,
      createdAt: "2026-05-12T10:00:00.000Z",
      updatedAt: "2026-05-12T11:00:00.000Z",
    });
  });

  it("Deve mapear approvedAt para null quando a coluna é nula", () => {
    expect(toDraftEntity({ ...row, approvedAt: null }).approvedAt).toBeNull();
  });
});

describe("Dado o PostgresDraftRepository", () => {
  it("Deve inserir na tabela drafts", async () => {
    const { db, calls } = spyDb([row]);
    await new PostgresDraftRepository(db).create(input);
    expect(calls.insertTable).toBe(drafts);
  });

  it("Deve buscar por id filtrando drafts.id", async () => {
    const { db, calls } = spyDb([row]);
    await new PostgresDraftRepository(db).findById(row.id);
    expect(calls.fromTable).toBe(drafts);
    expect(eq).toHaveBeenCalledWith(drafts.id, row.id);
  });

  it("Deve filtrar no banco por drafts.status quando busca por status", async () => {
    const { db, calls } = spyDb([row]);
    const result = await new PostgresDraftRepository(db).findByStatus(
      row.status,
    );
    expect(calls.fromTable).toBe(drafts);
    expect(eq).toHaveBeenCalledWith(drafts.status, row.status);
    expect(result[0]?.id).toBe(row.id);
  });

  it("Deve filtrar no banco por drafts.publishedPostId (Fase 5 retry lookup)", async () => {
    const { db, calls } = spyDb([{ ...row, publishedPostId: POST_ID }]);
    const result = await new PostgresDraftRepository(
      db,
    ).findByPublishedPostId(POST_ID);
    expect(calls.fromTable).toBe(drafts);
    expect(eq).toHaveBeenCalledWith(drafts.publishedPostId, POST_ID);
    expect(result?.id).toBe(row.id);
  });

  it("Deve fazer CAS de pending->approved registrando approvedAt", async () => {
    const { db, calls } = spyDb([{ ...row, status: "approved" }]);
    const result = await new PostgresDraftRepository(db).approve(row.id);
    expect(calls.setValue?.status).toBe("approved");
    expect(calls.setValue?.approvedAt).toBeInstanceOf(Date);
    expect(eq).toHaveBeenCalledWith(drafts.id, row.id);
    expect(inArray).toHaveBeenCalledWith(drafts.status, ["pending"]);
    expect(result?.status).toBe("approved");
  });

  it("Deve solicitar edição setando editNotes (from pending)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "edit_requested" }]);
    await new PostgresDraftRepository(db).requestEdit(row.id, "Revise");
    expect(calls.setValue?.status).toBe("edit_requested");
    expect(calls.setValue?.editNotes).toBe("Revise");
    expect(eq).toHaveBeenCalledWith(drafts.id, row.id);
    expect(inArray).toHaveBeenCalledWith(drafts.status, ["pending"]);
  });

  it("Deve limpar editNotes ao reenviar (reset G16, from edit_requested)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "pending" }]);
    await new PostgresDraftRepository(db).resubmit(row.id);
    expect(calls.setValue?.status).toBe("pending");
    expect(calls.setValue?.editNotes).toBeNull();
    expect(inArray).toHaveBeenCalledWith(drafts.status, ["edit_requested"]);
  });

  it("Deve publicar fixando publishedPostId (from approved)", async () => {
    const { db, calls } = spyDb([
      { ...row, status: "published", publishedPostId: POST_ID },
    ]);
    const result = await new PostgresDraftRepository(db).publish(
      row.id,
      POST_ID,
    );
    expect(calls.setValue?.status).toBe("published");
    expect(calls.setValue?.publishedPostId).toBe(POST_ID);
    expect(eq).toHaveBeenCalledWith(drafts.id, row.id);
    expect(inArray).toHaveBeenCalledWith(drafts.status, ["approved"]);
    expect(result?.publishedPostId).toBe(POST_ID);
  });

  it("Deve retornar undefined quando o CAS não casa (0 linhas)", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresDraftRepository(db).approve(row.id),
    ).toBeUndefined();
  });
});

describe("Dado o getDraftRepository com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");
    expect(getDraftRepository()).toBeInstanceOf(PostgresDraftRepository);
  });
});
