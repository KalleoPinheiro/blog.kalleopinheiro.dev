import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/auth/services/session", () => ({ readSession: vi.fn() }));

import { readSession } from "@/modules/auth/services/session";
import {
  approveDraftAction,
  approveProposalAction,
  rejectProposalAction,
  requestDraftEditAction,
  requestProposalRevisionAction,
} from "@/modules/curation/actions/curation.actions";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
} from "@/modules/curation/domain/curation.types";

const sessionMock = vi.mocked(readSession);
const admin = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

const proposalInput: CreateProposalInput = {
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
};

const draftInput: CreateDraftInput = {
  proposalId: "11111111-1111-4111-8111-111111111111",
  title: "Título",
  slug: "rascunho-acao",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
};

const MISSING_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  sessionMock.mockReset();
});

describe("Dado o approveProposalAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await approveProposalAction(MISSING_ID)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve aprovar quando admin e a proposta está pendente", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getProposalRepository().create(proposalInput);
    expect(await approveProposalAction(created.id)).toEqual({ success: true });
  });

  it("Deve retornar conflito quando a proposta não está no estado esperado", async () => {
    sessionMock.mockResolvedValue(admin);
    const result = await approveProposalAction(MISSING_ID);
    expect(result.success).toBe(false);
  });
});

describe("Dado o rejectProposalAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await rejectProposalAction(MISSING_ID)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve rejeitar quando admin e a proposta está pendente", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getProposalRepository().create(proposalInput);
    expect(await rejectProposalAction(created.id)).toEqual({ success: true });
  });

  it("Deve retornar conflito quando a proposta não está no estado esperado", async () => {
    sessionMock.mockResolvedValue(admin);
    expect((await rejectProposalAction(MISSING_ID)).success).toBe(false);
  });
});

describe("Dado o requestProposalRevisionAction", () => {
  it("Deve negar (auth antes da validação) quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await requestProposalRevisionAction(MISSING_ID, "  ")).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve exigir notas não vazias", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getProposalRepository().create(proposalInput);
    expect(await requestProposalRevisionAction(created.id, "  ")).toEqual({
      success: false,
      error: "Informe as notas da revisão",
    });
  });

  it("Deve solicitar revisão quando admin e há notas", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getProposalRepository().create(proposalInput);
    expect(
      await requestProposalRevisionAction(created.id, "Ajuste o título"),
    ).toEqual({ success: true });
  });
});

describe("Dado o approveDraftAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await approveDraftAction(MISSING_ID)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve aprovar quando admin e o rascunho está pendente", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getDraftRepository().create(draftInput);
    expect(await approveDraftAction(created.id)).toEqual({ success: true });
  });
});

describe("Dado o requestDraftEditAction", () => {
  it("Deve negar (auth antes da validação) quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await requestDraftEditAction(MISSING_ID, "")).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve exigir notas não vazias", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getDraftRepository().create(draftInput);
    expect(await requestDraftEditAction(created.id, "")).toEqual({
      success: false,
      error: "Informe as notas da edição",
    });
  });

  it("Deve solicitar edição quando admin e há notas", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getDraftRepository().create(draftInput);
    expect(await requestDraftEditAction(created.id, "Revise a intro")).toEqual({
      success: true,
    });
  });
});
