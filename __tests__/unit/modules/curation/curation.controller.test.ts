import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveDraft,
  approveProposal,
  discardRawItem,
  formatPublishDate,
  getDraft,
  getProposal,
  ingestRawItem,
  listDrafts,
  listProposals,
  listRawItems,
  publishDraft,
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
import type { PublishTransaction } from "@/modules/curation/data/publish.transaction";
import { InMemoryRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
  CreateRawItemInput,
  Draft,
  Proposal,
  RawItem,
} from "@/modules/curation/domain/curation.types";
import { InMemoryPostRepository } from "@/modules/posts/data/post.repository";
import type { Post } from "@/modules/posts/domain/post.types";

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
  let rawStore: Map<string, RawItem>;
  let runTransaction: <T>(
    work: (tx: CurationTransaction) => Promise<T>,
  ) => Promise<T>;

  beforeEach(() => {
    rawStore = new Map<string, RawItem>();
    repository = new InMemoryRawItemRepository(rawStore);
    const tx: CurationTransaction = {
      rawItems: repository,
      proposals: new InMemoryProposalRepository(new Map<string, Proposal>()),
      drafts: new InMemoryDraftRepository(new Map<string, Draft>()),
    };
    runTransaction = (work) => work(tx);
  });

  it("Deve canonicalizar o sourceUrl, criar e auto-enfileirar o item", async () => {
    // Act
    const result = await ingestRawItem(runTransaction, rawItemInput);

    // Assert: created and transitioned new → queued so Ideate can consume it
    expect(result).toEqual({
      ok: true,
      created: expect.objectContaining({
        sourceUrl: "https://example.com/a",
        status: "queued",
      }),
    });
    // And it is discoverable in the ideation queue.
    const queue = await listRawItems(repository, "queued");
    expect(queue).toHaveLength(1);
    expect(queue[0].sourceUrl).toBe("https://example.com/a");
  });

  it("Deve deduplicar (created undefined) quando o sourceUrl canônico já existe", async () => {
    // Arrange
    await ingestRawItem(runTransaction, rawItemInput);

    // Act: mesma URL após canonicalização (variação equivalente)
    const result = await ingestRawItem(runTransaction, {
      ...rawItemInput,
      sourceUrl: "https://example.com/a",
    });

    // Assert
    expect(result).toEqual({ ok: true, created: undefined });
  });

  it("Deve retornar invalid_url quando o esquema não é http/https", async () => {
    // Act
    const result = await ingestRawItem(runTransaction, {
      ...rawItemInput,
      sourceUrl: "ftp://example.com/x",
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "invalid_url" });
  });

  it("Deve propagar (não engolir) uma falha no queue, para o runner poder rollback ambos os writes", async () => {
    // Arrange: `queue` throws mid-transaction. `ingestRawItem` must let this
    // propagate to `runTransaction` uncaught — that's what lets the real
    // Postgres runner roll back the `ingest` write too, so the item never
    // commits stuck in `new` (spec B2).
    vi.spyOn(repository, "queue").mockRejectedValueOnce(
      new Error("boom mid-transaction"),
    );

    // Act & Assert
    await expect(
      ingestRawItem(runTransaction, rawItemInput),
    ).rejects.toThrow("boom mid-transaction");
  });
});

describe("Dado o listRawItems", () => {
  let repository: InMemoryRawItemRepository;

  beforeEach(() => {
    repository = new InMemoryRawItemRepository(new Map<string, RawItem>());
  });

  async function seedQueuedAndNew(): Promise<void> {
    const queued = await repository.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/q",
      title: "Na fila",
      summary: null,
      publishedAt: null,
      tags: [],
    });
    await repository.queue(queued.id);
    await repository.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/n",
      title: "Novo",
      summary: null,
      publishedAt: null,
      tags: [],
    });
  }

  it("Deve retornar todos quando o status é undefined", async () => {
    await seedQueuedAndNew();
    expect(await listRawItems(repository)).toHaveLength(2);
  });

  it("Deve filtrar pelo status informado", async () => {
    await seedQueuedAndNew();
    const queued = await listRawItems(repository, "queued");
    expect(queued).toHaveLength(1);
    expect(queued[0].status).toBe("queued");
  });
});

describe("Dado o discardRawItem", () => {
  let repository: InMemoryRawItemRepository;

  beforeEach(() => {
    repository = new InMemoryRawItemRepository(new Map<string, RawItem>());
  });

  const seedInput = {
    sourceType: "rss" as const,
    sourceUrl: "https://example.com/discard",
    title: "Descartável",
    summary: null,
    publishedAt: null,
    tags: [],
  };

  it("Deve descartar retornando ok quando o item está 'new'", async () => {
    const created = await repository.create(seedInput);

    const result = await discardRawItem(repository, created.id);

    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "discarded" }),
    });
  });

  it("Deve descartar retornando ok quando o item está 'queued'", async () => {
    const created = await repository.create(seedInput);
    await repository.queue(created.id);

    const result = await discardRawItem(repository, created.id);

    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "discarded" }),
    });
  });

  it("Deve retornar conflito quando o item já foi descartado", async () => {
    const created = await repository.create(seedInput);
    await repository.discard(created.id);

    const result = await discardRawItem(repository, created.id);

    expect(result).toEqual({ ok: false, reason: "conflict" });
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

const PROPOSAL_ID = "11111111-1111-4111-8111-111111111111";

const approvedDraftContent: CreateDraftInput = {
  proposalId: PROPOSAL_ID,
  title: "RSC Mental Model",
  slug: "rsc-mental-model-pub",
  content: `# corpo ${"palavra ".repeat(210)}`,
  excerpt: "Resumo do artigo",
  tags: ["React", "Next.js"],
  category: "dev",
  coverImagePrompt: null,
};

describe("Dado o publishDraft (§2.5 G7)", () => {
  let draftsRepo: InMemoryDraftRepository;
  let postsRepo: InMemoryPostRepository;
  let draftStore: Map<string, Draft>;
  let postStore: Map<string, Post>;
  let runTransaction: <T>(
    work: (tx: PublishTransaction) => Promise<T>,
  ) => Promise<T>;

  beforeEach(() => {
    draftStore = new Map();
    postStore = new Map();
    draftsRepo = new InMemoryDraftRepository(draftStore);
    postsRepo = new InMemoryPostRepository(postStore);
    const tx: PublishTransaction = { drafts: draftsRepo, posts: postsRepo };
    runTransaction = (work) => work(tx);
  });

  async function seedApprovedDraft(
    overrides: Partial<CreateDraftInput> = {},
  ): Promise<string> {
    const draft = await draftsRepo.create({
      ...approvedDraftContent,
      ...overrides,
    });
    await draftsRepo.approve(draft.id);
    return draft.id;
  }

  it("Deve criar o post e publicar o draft quando aprovado e slug livre", async () => {
    // Arrange
    const draftId = await seedApprovedDraft();

    // Act
    const result = await publishDraft(runTransaction, draftId);

    // Assert
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.status).toBe("published");
    expect(result.draft.publishedPostId).toBe(result.post.id);
    expect(postStore.size).toBe(1);
    expect(draftStore.get(draftId)?.status).toBe("published");
  });

  it("Deve derivar readMin estimado a partir da contagem de palavras (mínimo 1)", async () => {
    // Arrange: short content (fewer than 200 words)
    const draftId = await seedApprovedDraft({
      slug: "curto",
      content: "curto",
    });

    // Act
    const result = await publishDraft(runTransaction, draftId);

    // Assert
    expect(result.ok && result.post.readMin).toBe(1);
  });

  it("Deve retornar conflict quando o draft não está approved", async () => {
    // Arrange: draft still in 'pending'
    const draft = await draftsRepo.create(approvedDraftContent);

    // Act
    const result = await publishDraft(runTransaction, draft.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(postStore.size).toBe(0);
  });

  it("Deve retornar conflict quando o draftId não existe", async () => {
    const result = await publishDraft(runTransaction, PROPOSAL_ID);
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve retornar slug_taken quando o slug já existe nos posts", async () => {
    // Arrange: pre-existing post with the same slug
    await postsRepo.create({
      slug: "rsc-mental-model-pub",
      category: "dev",
      title: "Outro",
      excerpt: "Outro",
      date: "10 Jun 2026",
      readMin: 5,
      author: "Kalleo Pinheiro",
      tags: [],
    });
    const draftId = await seedApprovedDraft();

    // Act
    const result = await publishDraft(runTransaction, draftId);

    // Assert
    expect(result).toEqual({ ok: false, reason: "slug_taken" });
    expect(postStore.size).toBe(1); // no new post added
  });

  it("Deve retornar invalid_category quando a categoria do draft não é uma CategoryKey válida", async () => {
    // Arrange: approved draft with a free-text category not in the enum
    const draftId = await seedApprovedDraft({
      slug: "cat-invalida",
      category: "nao-existe",
    });

    // Act
    const result = await publishDraft(runTransaction, draftId);

    // Assert
    expect(result).toEqual({ ok: false, reason: "invalid_category" });
    expect(postStore.size).toBe(0);
  });

  it("Deve retornar conflict quando o CAS de publish falha após criar o post (concorrência)", async () => {
    // Arrange: an approved draft, but a tx whose publish loses the race (CAS
    // miss → undefined) even though findById still sees it as approved.
    const draftId = await seedApprovedDraft({ slug: "corrida" });
    const racingDrafts = new InMemoryDraftRepository(draftStore);
    racingDrafts.publish = async () => undefined;
    const racingTx: PublishTransaction = {
      posts: postsRepo,
      drafts: racingDrafts,
    };

    // Act
    const result = await publishDraft((work) => work(racingTx), draftId);

    // Assert: the Post was created in this tx, but the publish CAS missed; the
    // surrounding DB transaction would roll the Post back, so this maps to 409.
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve retornar slug_taken quando o INSERT perde a corrida (UNIQUE 23505)", async () => {
    // Arrange: slug livre no pre-check, mas o INSERT colide com a constraint
    // (outro publish concorrente criou o mesmo slug nesse meio-tempo).
    const draftId = await seedApprovedDraft({ slug: "corrida-slug" });
    const racingPosts = new InMemoryPostRepository(postStore);
    racingPosts.create = async () => {
      throw Object.assign(new Error("duplicate key value"), { code: "23505" });
    };
    const racingTx: PublishTransaction = {
      posts: racingPosts,
      drafts: draftsRepo,
    };

    // Act
    const result = await publishDraft((work) => work(racingTx), draftId);

    // Assert: a violação de UNIQUE vira slug_taken, não um 500.
    expect(result).toEqual({ ok: false, reason: "slug_taken" });
  });

  it("Deve propagar erros que não são violação de UNIQUE", async () => {
    // Arrange
    const draftId = await seedApprovedDraft({ slug: "erro-real" });
    const failingPosts = new InMemoryPostRepository(postStore);
    failingPosts.create = async () => {
      throw new Error("db down");
    };
    const failingTx: PublishTransaction = {
      posts: failingPosts,
      drafts: draftsRepo,
    };

    // Act & Assert
    await expect(
      publishDraft((work) => work(failingTx), draftId),
    ).rejects.toThrow("db down");
  });
});

describe("Dado formatPublishDate", () => {
  it("Deve formatar publicação de madrugada UTC como o dia anterior no fuso de São Paulo", () => {
    // Arrange
    const utcDate = new Date("2026-07-02T02:30:00Z");

    // Act
    const result = formatPublishDate(utcDate);

    // Assert
    expect(result).toBe("01 Jul 2026");
  });

  it("Deve manter o formato original quando não há troca de dia", () => {
    // Arrange
    const utcDate = new Date("2026-07-01T15:00:00Z");

    // Act
    const result = formatPublishDate(utcDate);

    // Assert
    expect(result).toBe("01 Jul 2026");
  });
});
