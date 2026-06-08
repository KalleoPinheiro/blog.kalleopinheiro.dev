import { beforeEach, describe, expect, it } from "vitest";
import {
  approveDraft,
  approveProposal,
  getDraft,
  getProposal,
  listDrafts,
  listProposals,
  rejectProposal,
  requestDraftEdit,
  requestProposalRevision,
} from "@/modules/curation/api/curation.controller";
import { InMemoryDraftRepository } from "@/modules/curation/data/draft.repository";
import { InMemoryProposalRepository } from "@/modules/curation/data/proposal.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
  Draft,
  Proposal,
} from "@/modules/curation/domain/curation.types";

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
  slug: "meu-rascunho",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
};

describe("Dado o controller de curadoria — Proposals", () => {
  let repository: InMemoryProposalRepository;
  let store: Map<string, Proposal>;

  beforeEach(() => {
    store = new Map();
    repository = new InMemoryProposalRepository(store);
  });

  it("Deve listar propostas filtrando por status", async () => {
    const a = await repository.create(proposalInput);
    await repository.create(proposalInput);
    await repository.approve(a.id);

    expect(await listProposals(repository)).toHaveLength(2);
    expect(await listProposals(repository, "pending")).toHaveLength(1);
    expect(await listProposals(repository, "approved")).toHaveLength(1);
  });

  it("Deve recuperar uma proposta pelo id", async () => {
    const created = await repository.create(proposalInput);
    expect((await getProposal(repository, created.id))?.id).toBe(created.id);
  });

  it("Deve aprovar uma proposta pendente retornando ok", async () => {
    const created = await repository.create(proposalInput);
    const result = await approveProposal(repository, created.id);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entity.status).toBe("approved");
    }
  });

  it("Deve rejeitar uma proposta pendente retornando ok", async () => {
    const created = await repository.create(proposalInput);
    const result = await rejectProposal(repository, created.id);
    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "rejected" }),
    });
  });

  it("Deve solicitar revisão guardando as notas", async () => {
    const created = await repository.create(proposalInput);
    const result = await requestProposalRevision(
      repository,
      created.id,
      "Ajuste o título",
    );
    expect(result.ok && result.entity.revisionNotes).toBe("Ajuste o título");
  });

  it("Deve retornar conflict ao aprovar fora do estado pending", async () => {
    const created = await repository.create(proposalInput);
    await repository.approve(created.id);
    expect(await approveProposal(repository, created.id)).toEqual({
      ok: false,
      reason: "conflict",
    });
  });

  it("Deve retornar conflict ao agir sobre id inexistente", async () => {
    expect(await rejectProposal(repository, "missing")).toEqual({
      ok: false,
      reason: "conflict",
    });
  });
});

describe("Dado o controller de curadoria — Drafts", () => {
  let repository: InMemoryDraftRepository;
  let store: Map<string, Draft>;

  beforeEach(() => {
    store = new Map();
    repository = new InMemoryDraftRepository(store);
  });

  it("Deve listar rascunhos filtrando por status", async () => {
    const a = await repository.create(draftInput);
    await repository.create({ ...draftInput, slug: "outro" });
    await repository.approve(a.id);

    expect(await listDrafts(repository)).toHaveLength(2);
    expect(await listDrafts(repository, "approved")).toHaveLength(1);
  });

  it("Deve recuperar um rascunho pelo id", async () => {
    const created = await repository.create(draftInput);
    expect((await getDraft(repository, created.id))?.id).toBe(created.id);
  });

  it("Deve aprovar um rascunho pendente retornando ok", async () => {
    const created = await repository.create(draftInput);
    const result = await approveDraft(repository, created.id);
    expect(result.ok && result.entity.status).toBe("approved");
  });

  it("Deve solicitar edição guardando as notas", async () => {
    const created = await repository.create(draftInput);
    const result = await requestDraftEdit(repository, created.id, "Revise");
    expect(result.ok && result.entity.editNotes).toBe("Revise");
  });

  it("Deve retornar conflict ao solicitar edição fora do estado pending", async () => {
    const created = await repository.create(draftInput);
    await repository.approve(created.id);
    expect(await requestDraftEdit(repository, created.id, "x")).toEqual({
      ok: false,
      reason: "conflict",
    });
  });
});
