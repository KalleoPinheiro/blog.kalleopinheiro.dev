import { beforeEach, describe, expect, it } from "vitest";
import {
  approveDraft,
  approveProposal,
  getDraft,
  getProposal,
  ingestRawItem,
  listDrafts,
  listProposals,
  rejectProposal,
  requestDraftEdit,
  requestProposalRevision,
  resubmitDraft,
  resubmitProposal,
  submitDraft,
  submitProposal,
} from "@/modules/curation/api/curation.controller";
import type { CurationTransaction } from "@/modules/curation/data/curation.transaction";
import { InMemoryDraftRepository } from "@/modules/curation/data/draft.repository";
import { InMemoryProposalRepository } from "@/modules/curation/data/proposal.repository";
import { InMemoryRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
  CreateRawItemInput,
  Draft,
  Proposal,
  RawItem,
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

  it("Deve filtrar por status quando há propostas em estados distintos", async () => {
    // Arrange
    const pendingProposal = await repository.create(proposalInput);
    await repository.create(proposalInput);
    await repository.approve(pendingProposal.id);

    // Act
    const all = await listProposals(repository);
    const pending = await listProposals(repository, "pending");
    const approved = await listProposals(repository, "approved");

    // Assert
    expect(all).toHaveLength(2);
    expect(pending).toHaveLength(1);
    expect(approved).toHaveLength(1);
  });

  it("Deve recuperar uma proposta quando o id existe", async () => {
    // Arrange
    const created = await repository.create(proposalInput);

    // Act
    const found = await getProposal(repository, created.id);

    // Assert
    expect(found?.id).toBe(created.id);
  });

  it("Deve aprovar retornando ok quando a proposta está pendente", async () => {
    // Arrange
    const created = await repository.create(proposalInput);

    // Act
    const result = await approveProposal(repository, created.id);

    // Assert
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entity.status).toBe("approved");
    }
  });

  it("Deve rejeitar retornando ok quando a proposta está pendente", async () => {
    // Arrange
    const created = await repository.create(proposalInput);

    // Act
    const result = await rejectProposal(repository, created.id);

    // Assert
    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "rejected" }),
    });
  });

  it("Deve guardar as notas quando solicita revisão", async () => {
    // Arrange
    const created = await repository.create(proposalInput);

    // Act
    const result = await requestProposalRevision(
      repository,
      created.id,
      "Ajuste o título",
    );

    // Assert
    expect(result.ok && result.entity.revisionNotes).toBe("Ajuste o título");
  });

  it("Deve retornar conflict quando aprova fora do estado pending", async () => {
    // Arrange
    const created = await repository.create(proposalInput);
    await repository.approve(created.id);

    // Act
    const result = await approveProposal(repository, created.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve retornar conflict quando o id não existe", async () => {
    // Act
    const result = await rejectProposal(repository, "missing");

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});

describe("Dado o controller de curadoria — Drafts", () => {
  let repository: InMemoryDraftRepository;
  let store: Map<string, Draft>;

  beforeEach(() => {
    store = new Map();
    repository = new InMemoryDraftRepository(store);
  });

  it("Deve filtrar por status quando há rascunhos em estados distintos", async () => {
    // Arrange
    const pendingDraft = await repository.create(draftInput);
    await repository.create({ ...draftInput, slug: "outro" });
    await repository.approve(pendingDraft.id);

    // Act
    const all = await listDrafts(repository);
    const approved = await listDrafts(repository, "approved");

    // Assert
    expect(all).toHaveLength(2);
    expect(approved).toHaveLength(1);
  });

  it("Deve recuperar um rascunho quando o id existe", async () => {
    // Arrange
    const created = await repository.create(draftInput);

    // Act
    const found = await getDraft(repository, created.id);

    // Assert
    expect(found?.id).toBe(created.id);
  });

  it("Deve aprovar retornando ok quando o rascunho está pendente", async () => {
    // Arrange
    const created = await repository.create(draftInput);

    // Act
    const result = await approveDraft(repository, created.id);

    // Assert
    expect(result.ok && result.entity.status).toBe("approved");
  });

  it("Deve guardar as notas quando solicita edição", async () => {
    // Arrange
    const created = await repository.create(draftInput);

    // Act
    const result = await requestDraftEdit(repository, created.id, "Revise");

    // Assert
    expect(result.ok && result.entity.editNotes).toBe("Revise");
  });

  it("Deve retornar conflict quando solicita edição fora do estado pending", async () => {
    // Arrange
    const created = await repository.create(draftInput);
    await repository.approve(created.id);

    // Act
    const result = await requestDraftEdit(repository, created.id, "x");

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});

const rawItemInput: CreateRawItemInput = {
  sourceType: "rss",
  sourceUrl: "https://Example.com/a/?utm_source=x#frag",
  title: "Título",
  summary: null,
  publishedAt: null,
  tags: ["react"],
};

describe("Dado o ingestRawItem", () => {
  let repository: InMemoryRawItemRepository;

  beforeEach(() => {
    repository = new InMemoryRawItemRepository(new Map<string, RawItem>());
  });

  it("Deve canonicalizar o sourceUrl e criar o item", async () => {
    // Act
    const result = await ingestRawItem(repository, rawItemInput);

    // Assert
    expect(result).toEqual({
      ok: true,
      created: expect.objectContaining({
        sourceUrl: "https://example.com/a",
        status: "new",
      }),
    });
  });

  it("Deve deduplicar (created undefined) quando o sourceUrl canônico já existe", async () => {
    // Arrange
    await ingestRawItem(repository, rawItemInput);

    // Act: mesma URL após canonicalização (variação equivalente)
    const result = await ingestRawItem(repository, {
      ...rawItemInput,
      sourceUrl: "https://example.com/a",
    });

    // Assert
    expect(result).toEqual({ ok: true, created: undefined });
  });

  it("Deve retornar invalid_url quando o esquema não é http/https", async () => {
    // Act
    const result = await ingestRawItem(repository, {
      ...rawItemInput,
      sourceUrl: "ftp://example.com/x",
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "invalid_url" });
  });
});

describe("Dado o submitProposal (consumo G2)", () => {
  let rawItems: InMemoryRawItemRepository;
  let proposals: InMemoryProposalRepository;
  let rawStore: Map<string, RawItem>;
  let proposalStore: Map<string, Proposal>;
  let runTransaction: <T>(
    work: (tx: CurationTransaction) => Promise<T>,
  ) => Promise<T>;

  beforeEach(() => {
    rawStore = new Map();
    proposalStore = new Map();
    rawItems = new InMemoryRawItemRepository(rawStore);
    proposals = new InMemoryProposalRepository(proposalStore);
    const tx: CurationTransaction = {
      rawItems,
      proposals,
      drafts: new InMemoryDraftRepository(new Map<string, Draft>()),
    };
    runTransaction = (work) => work(tx);
  });

  async function seedQueuedRawItem(): Promise<string> {
    const item = await rawItems.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/a",
      title: "Origem",
      summary: null,
      publishedAt: null,
      tags: ["react"],
    });
    await rawItems.queue(item.id);
    return item.id;
  }

  it("Deve consumir o RawItem (queued→ideated) e criar a proposta", async () => {
    // Arrange
    const rawItemId = await seedQueuedRawItem();

    // Act
    const result = await submitProposal(runTransaction, {
      ...proposalInput,
      rawItemId,
    });

    // Assert
    expect(result.ok).toBe(true);
    expect(rawStore.get(rawItemId)?.status).toBe("ideated");
    expect(proposalStore.size).toBe(1);
  });

  it("Deve retornar conflict e não criar proposta quando o RawItem não está queued", async () => {
    // Arrange: item recém-criado (status 'new', não 'queued')
    const item = await rawItems.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/b",
      title: "Nova",
      summary: null,
      publishedAt: null,
      tags: [],
    });

    // Act
    const result = await submitProposal(runTransaction, {
      ...proposalInput,
      rawItemId: item.id,
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(proposalStore.size).toBe(0);
    expect(rawStore.get(item.id)?.status).toBe("new");
  });

  it("Deve criar a proposta sem consumir nada quando rawItemId é null", async () => {
    // Act
    const result = await submitProposal(runTransaction, {
      ...proposalInput,
      rawItemId: null,
    });

    // Assert
    expect(result.ok && result.proposal.status).toBe("pending");
    expect(proposalStore.size).toBe(1);
  });
});

describe("Dado o resubmitProposal / resubmitDraft (G16)", () => {
  it("Deve reenfileirar a proposta (revision_requested→pending) limpando a revisão", async () => {
    // Arrange
    const repository = new InMemoryProposalRepository(new Map());
    const created = await repository.create(proposalInput);
    await repository.requestRevision(created.id, "Ajuste");

    // Act
    const result = await resubmitProposal(repository, created.id);

    // Assert
    expect(result.ok && result.entity.status).toBe("pending");
    expect(result.ok && result.entity.revisionNotes).toBeNull();
  });

  it("Deve retornar conflict ao reenviar uma proposta fora de revision_requested", async () => {
    // Arrange: proposta pendente (não em revision_requested)
    const repository = new InMemoryProposalRepository(new Map());
    const created = await repository.create(proposalInput);

    // Act
    const result = await resubmitProposal(repository, created.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve reenfileirar o rascunho (edit_requested→pending) limpando as notas", async () => {
    // Arrange
    const repository = new InMemoryDraftRepository(new Map());
    const created = await repository.create(draftInput);
    await repository.requestEdit(created.id, "Revise");

    // Act
    const result = await resubmitDraft(repository, created.id);

    // Assert
    expect(result.ok && result.entity.status).toBe("pending");
    expect(result.ok && result.entity.editNotes).toBeNull();
  });

  it("Deve retornar conflict ao reenviar um rascunho fora de edit_requested", async () => {
    // Arrange
    const repository = new InMemoryDraftRepository(new Map());
    const created = await repository.create(draftInput);

    // Act
    const result = await resubmitDraft(repository, created.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});

describe("Dado o submitDraft (consumo G2/G3)", () => {
  let proposals: InMemoryProposalRepository;
  let drafts: InMemoryDraftRepository;
  let proposalStore: Map<string, Proposal>;
  let draftStore: Map<string, Draft>;
  let runTransaction: <T>(
    work: (tx: CurationTransaction) => Promise<T>,
  ) => Promise<T>;

  beforeEach(() => {
    proposalStore = new Map();
    draftStore = new Map();
    proposals = new InMemoryProposalRepository(proposalStore);
    drafts = new InMemoryDraftRepository(draftStore);
    const tx = {
      proposals,
      drafts,
      rawItems: new InMemoryRawItemRepository(new Map<string, RawItem>()),
    } as CurationTransaction;
    runTransaction = (work) => work(tx);
  });

  async function seedApprovedProposal(): Promise<string> {
    const proposal = await proposals.create(proposalInput);
    await proposals.approve(proposal.id);
    return proposal.id;
  }

  function draftFor(proposalId: string): CreateDraftInput {
    return { ...draftInput, proposalId };
  }

  it("Deve consumir o Proposal (approved→drafted) e criar o draft", async () => {
    // Arrange
    const proposalId = await seedApprovedProposal();

    // Act
    const result = await submitDraft(runTransaction, draftFor(proposalId));

    // Assert
    expect(result.ok).toBe(true);
    expect(proposalStore.get(proposalId)?.status).toBe("drafted");
    expect(draftStore.size).toBe(1);
  });

  it("Deve retornar conflict e não criar draft quando o Proposal não está approved", async () => {
    // Arrange: proposta pendente (não aprovada)
    const proposal = await proposals.create(proposalInput);

    // Act
    const result = await submitDraft(runTransaction, draftFor(proposal.id));

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(draftStore.size).toBe(0);
    expect(proposalStore.get(proposal.id)?.status).toBe("pending");
  });
});
