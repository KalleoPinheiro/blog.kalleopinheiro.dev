import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getProposalRepository,
  PostgresProposalRepository,
  toProposalEntity,
} from "@/modules/curation/data/proposal.repository";
import type { CreateProposalInput } from "@/modules/curation/domain/curation.types";
import type { Database } from "@/modules/shared/database/client";
import {
  type ProposalRow,
  proposals,
} from "@/modules/shared/database/schema/proposals";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn(actual.eq), inArray: vi.fn(actual.inArray) };
});

const row: ProposalRow = {
  id: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
  status: "pending",
  revisionNotes: null,
  reviewedAt: new Date("2026-05-12T10:00:00.000Z"),
  createdAt: new Date("2026-05-12T10:00:00.000Z"),
  updatedAt: new Date("2026-05-12T11:00:00.000Z"),
};

const input: CreateProposalInput = {
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
};

interface Calls {
  fromTable?: unknown;
  insertTable?: unknown;
  setValue?: Record<string, unknown>;
}

function spyDb(rows: ProposalRow[]): { db: Database; calls: Calls } {
  const calls: Calls = {};
  const db = {
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        const result = Promise.resolve(rows) as Promise<ProposalRow[]> & {
          where: () => Promise<ProposalRow[]>;
        };
        result.where = () => Promise.resolve(rows);
        return result;
      },
    }),
    insert: (table: unknown) => {
      calls.insertTable = table;
      return {
        values: () => ({ returning: () => Promise.resolve(rows) }),
      };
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

describe("Dado o toProposalEntity", () => {
  it("Deve converter reviewedAt/timestamps em ISO quando presentes", () => {
    expect(toProposalEntity(row)).toEqual({
      id: row.id,
      rawItemId: null,
      title: "Título",
      angle: "Ângulo",
      targetAudience: "Devs",
      outline: ["Intro", "Corpo"],
      status: "pending",
      revisionNotes: null,
      reviewedAt: "2026-05-12T10:00:00.000Z",
      createdAt: "2026-05-12T10:00:00.000Z",
      updatedAt: "2026-05-12T11:00:00.000Z",
    });
  });

  it("Deve mapear reviewedAt para null quando a coluna é nula", () => {
    expect(
      toProposalEntity({ ...row, reviewedAt: null }).reviewedAt,
    ).toBeNull();
  });
});

describe("Dado o PostgresProposalRepository", () => {
  it("Deve inserir na tabela proposals", async () => {
    const { db, calls } = spyDb([row]);
    await new PostgresProposalRepository(db).create(input);
    expect(calls.insertTable).toBe(proposals);
  });

  it("Deve buscar por id filtrando proposals.id", async () => {
    const { db, calls } = spyDb([row]);
    await new PostgresProposalRepository(db).findById(row.id);
    expect(calls.fromTable).toBe(proposals);
    expect(eq).toHaveBeenCalledWith(proposals.id, row.id);
  });

  it("Deve filtrar no banco por proposals.status quando busca por status", async () => {
    const { db, calls } = spyDb([row]);
    const result = await new PostgresProposalRepository(db).findByStatus(
      "pending",
    );
    expect(calls.fromTable).toBe(proposals);
    expect(eq).toHaveBeenCalledWith(proposals.status, "pending");
    expect(result[0]?.status).toBe("pending");
  });

  it("Deve fazer CAS de pending->approved registrando reviewedAt", async () => {
    const { db, calls } = spyDb([{ ...row, status: "approved" }]);
    const result = await new PostgresProposalRepository(db).approve(row.id);
    expect(calls.setValue?.status).toBe("approved");
    expect(calls.setValue?.reviewedAt).toBeInstanceOf(Date);
    expect(eq).toHaveBeenCalledWith(proposals.id, row.id);
    expect(inArray).toHaveBeenCalledWith(proposals.status, ["pending"]);
    expect(result?.status).toBe("approved");
  });

  it("Deve solicitar revisão setando notas e reviewedAt (from pending)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "revision_requested" }]);
    await new PostgresProposalRepository(db).requestRevision(row.id, "Ajuste");
    expect(calls.setValue?.status).toBe("revision_requested");
    expect(calls.setValue?.revisionNotes).toBe("Ajuste");
    expect(calls.setValue?.reviewedAt).toBeInstanceOf(Date);
    expect(eq).toHaveBeenCalledWith(proposals.id, row.id);
    expect(inArray).toHaveBeenCalledWith(proposals.status, ["pending"]);
  });

  it("Deve limpar notas/reviewedAt ao reenviar (reset G16, from revision_requested)", async () => {
    const { db, calls } = spyDb([{ ...row, status: "pending" }]);
    await new PostgresProposalRepository(db).resubmit(row.id);
    expect(calls.setValue?.status).toBe("pending");
    expect(calls.setValue?.revisionNotes).toBeNull();
    expect(calls.setValue?.reviewedAt).toBeNull();
    expect(eq).toHaveBeenCalledWith(proposals.id, row.id);
    expect(inArray).toHaveBeenCalledWith(proposals.status, [
      "revision_requested",
    ]);
  });

  it("Deve marcar como drafted a partir de approved", async () => {
    const { db, calls } = spyDb([{ ...row, status: "drafted" }]);
    await new PostgresProposalRepository(db).markDrafted(row.id);
    expect(calls.setValue?.status).toBe("drafted");
    expect(eq).toHaveBeenCalledWith(proposals.id, row.id);
    expect(inArray).toHaveBeenCalledWith(proposals.status, ["approved"]);
  });

  it("Deve rejeitar registrando reviewedAt", async () => {
    const { db, calls } = spyDb([{ ...row, status: "rejected" }]);
    await new PostgresProposalRepository(db).reject(row.id);
    expect(calls.setValue?.status).toBe("rejected");
    expect(calls.setValue?.reviewedAt).toBeInstanceOf(Date);
    expect(eq).toHaveBeenCalledWith(proposals.id, row.id);
    expect(inArray).toHaveBeenCalledWith(proposals.status, ["pending"]);
  });

  it("Deve retornar undefined quando o CAS não casa (0 linhas)", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresProposalRepository(db).approve(row.id),
    ).toBeUndefined();
  });
});

describe("Dado o getProposalRepository com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");
    expect(getProposalRepository()).toBeInstanceOf(PostgresProposalRepository);
  });
});
