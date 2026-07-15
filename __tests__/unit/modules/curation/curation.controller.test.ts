// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
import { withCurationTransaction } from "@/modules/curation/data/curation.transaction";
import {
  getDraftRepository,
  PostgresDraftRepository,
} from "@/modules/curation/data/draft.repository";
import {
  getProposalRepository,
  PostgresProposalRepository,
} from "@/modules/curation/data/proposal.repository";
import { withPublishTransaction } from "@/modules/curation/data/publish.transaction";
import {
  getRawItemRepository,
  PostgresRawItemRepository,
} from "@/modules/curation/data/raw-item.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
  CreateRawItemInput,
} from "@/modules/curation/domain/curation.types";
import {
  getPostRepository,
  PostgresPostRepository,
} from "@/modules/posts/data/post.repository";
import { truncateAllTables } from "../../../setup/test-db";

const proposalInput: CreateProposalInput = {
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
};

/** Drafts require a real Proposal row (FK, spec §1.3) — seeds one per test. */
async function seedProposalId(): Promise<string> {
  const proposal = await getProposalRepository().create(proposalInput);
  return proposal.id;
}

describe("Dado o controller de curadoria — Proposals", () => {
  beforeEach(truncateAllTables);

  it("Deve filtrar por status quando há propostas em estados distintos", async () => {
    // Arrange
    const pendingProposal = await getProposalRepository().create(proposalInput);
    await getProposalRepository().create(proposalInput);
    await getProposalRepository().approve(pendingProposal.id);

    // Act
    const all = await listProposals(getProposalRepository());
    const pending = await listProposals(getProposalRepository(), "pending");
    const approved = await listProposals(getProposalRepository(), "approved");

    // Assert
    expect(all).toHaveLength(2);
    expect(pending).toHaveLength(1);
    expect(approved).toHaveLength(1);
  });

  it("Deve recuperar uma proposta quando o id existe", async () => {
    // Arrange
    const created = await getProposalRepository().create(proposalInput);

    // Act
    const found = await getProposal(getProposalRepository(), created.id);

    // Assert
    expect(found?.id).toBe(created.id);
  });

  it("Deve aprovar retornando ok quando a proposta está pendente", async () => {
    // Arrange
    const created = await getProposalRepository().create(proposalInput);

    // Act
    const result = await approveProposal(getProposalRepository(), created.id);

    // Assert
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entity.status).toBe("approved");
    }
  });

  it("Deve rejeitar retornando ok quando a proposta está pendente", async () => {
    // Arrange
    const created = await getProposalRepository().create(proposalInput);

    // Act
    const result = await rejectProposal(getProposalRepository(), created.id);

    // Assert
    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "rejected" }),
    });
  });

  it("Deve guardar as notas quando solicita revisão", async () => {
    // Arrange
    const created = await getProposalRepository().create(proposalInput);

    // Act
    const result = await requestProposalRevision(
      getProposalRepository(),
      created.id,
      "Ajuste o título",
    );

    // Assert
    expect(result.ok && result.entity.revisionNotes).toBe("Ajuste o título");
  });

  it("Deve retornar conflict quando aprova fora do estado pending", async () => {
    // Arrange
    const created = await getProposalRepository().create(proposalInput);
    await getProposalRepository().approve(created.id);

    // Act
    const result = await approveProposal(getProposalRepository(), created.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve retornar conflict quando o id não existe", async () => {
    // Act
    const result = await rejectProposal(
      getProposalRepository(),
      "99999999-9999-4999-8999-999999999999",
    );

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});

describe("Dado o controller de curadoria — Drafts", () => {
  let draftInput: CreateDraftInput;

  beforeEach(async () => {
    await truncateAllTables();
    draftInput = {
      proposalId: await seedProposalId(),
      title: "Título",
      slug: "meu-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    };
  });

  it("Deve filtrar por status quando há rascunhos em estados distintos", async () => {
    // Arrange
    const pendingDraft = await getDraftRepository().create(draftInput);
    await getDraftRepository().create({ ...draftInput, slug: "outro" });
    await getDraftRepository().approve(pendingDraft.id);

    // Act
    const all = await listDrafts(getDraftRepository());
    const approved = await listDrafts(getDraftRepository(), "approved");

    // Assert
    expect(all).toHaveLength(2);
    expect(approved).toHaveLength(1);
  });

  it("Deve recuperar um rascunho quando o id existe", async () => {
    // Arrange
    const created = await getDraftRepository().create(draftInput);

    // Act
    const found = await getDraft(getDraftRepository(), created.id);

    // Assert
    expect(found?.id).toBe(created.id);
  });

  it("Deve aprovar retornando ok quando o rascunho está pendente", async () => {
    // Arrange
    const created = await getDraftRepository().create(draftInput);

    // Act
    const result = await approveDraft(getDraftRepository(), created.id);

    // Assert
    expect(result.ok && result.entity.status).toBe("approved");
  });

  it("Deve guardar as notas quando solicita edição", async () => {
    // Arrange
    const created = await getDraftRepository().create(draftInput);

    // Act
    const result = await requestDraftEdit(
      getDraftRepository(),
      created.id,
      "Revise",
    );

    // Assert
    expect(result.ok && result.entity.editNotes).toBe("Revise");
  });

  it("Deve retornar conflict quando solicita edição fora do estado pending", async () => {
    // Arrange
    const created = await getDraftRepository().create(draftInput);
    await getDraftRepository().approve(created.id);

    // Act
    const result = await requestDraftEdit(
      getDraftRepository(),
      created.id,
      "x",
    );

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
  beforeEach(truncateAllTables);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Deve canonicalizar o sourceUrl, criar e auto-enfileirar o item", async () => {
    // Act
    const result = await ingestRawItem(withCurationTransaction, rawItemInput);

    // Assert: created and transitioned new → queued so Ideate can consume it
    expect(result).toEqual({
      ok: true,
      created: expect.objectContaining({
        sourceUrl: "https://example.com/a",
        status: "queued",
      }),
    });
    // And it is discoverable in the ideation queue.
    const queue = await listRawItems(getRawItemRepository(), "queued");
    expect(queue).toHaveLength(1);
    expect(queue[0].sourceUrl).toBe("https://example.com/a");
  });

  it("Deve deduplicar (created undefined) quando o sourceUrl canônico já existe", async () => {
    // Arrange
    await ingestRawItem(withCurationTransaction, rawItemInput);

    // Act: mesma URL após canonicalização (variação equivalente)
    const result = await ingestRawItem(withCurationTransaction, {
      ...rawItemInput,
      sourceUrl: "https://example.com/a",
    });

    // Assert
    expect(result).toEqual({ ok: true, created: undefined });
  });

  it("Deve retornar invalid_url quando o esquema não é http/https", async () => {
    // Act
    const result = await ingestRawItem(withCurationTransaction, {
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
    vi.spyOn(
      PostgresRawItemRepository.prototype,
      "queue",
    ).mockRejectedValueOnce(new Error("boom mid-transaction"));

    // Act & Assert
    await expect(
      ingestRawItem(withCurationTransaction, rawItemInput),
    ).rejects.toThrow("boom mid-transaction");
    // The 'ingest' write inside the same transaction rolled back too.
    expect(await getRawItemRepository().findAll()).toHaveLength(0);
  });
});

describe("Dado o listRawItems", () => {
  beforeEach(truncateAllTables);

  async function seedQueuedAndNew(): Promise<void> {
    const queued = await getRawItemRepository().create({
      sourceType: "rss",
      sourceUrl: "https://example.com/q",
      title: "Na fila",
      summary: null,
      publishedAt: null,
      tags: [],
    });
    await getRawItemRepository().queue(queued.id);
    await getRawItemRepository().create({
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
    expect(await listRawItems(getRawItemRepository())).toHaveLength(2);
  });

  it("Deve filtrar pelo status informado", async () => {
    await seedQueuedAndNew();
    const queued = await listRawItems(getRawItemRepository(), "queued");
    expect(queued).toHaveLength(1);
    expect(queued[0].status).toBe("queued");
  });
});

describe("Dado o discardRawItem", () => {
  beforeEach(truncateAllTables);

  const seedInput = {
    sourceType: "rss" as const,
    sourceUrl: "https://example.com/discard",
    title: "Descartável",
    summary: null,
    publishedAt: null,
    tags: [],
  };

  it("Deve descartar retornando ok quando o item está 'new'", async () => {
    const created = await getRawItemRepository().create(seedInput);

    const result = await discardRawItem(getRawItemRepository(), created.id);

    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "discarded" }),
    });
  });

  it("Deve descartar retornando ok quando o item está 'queued'", async () => {
    const created = await getRawItemRepository().create(seedInput);
    await getRawItemRepository().queue(created.id);

    const result = await discardRawItem(getRawItemRepository(), created.id);

    expect(result).toEqual({
      ok: true,
      entity: expect.objectContaining({ status: "discarded" }),
    });
  });

  it("Deve retornar conflito quando o item já foi descartado", async () => {
    const created = await getRawItemRepository().create(seedInput);
    await getRawItemRepository().discard(created.id);

    const result = await discardRawItem(getRawItemRepository(), created.id);

    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});

describe("Dado o submitProposal (consumo G2)", () => {
  beforeEach(truncateAllTables);

  async function seedQueuedRawItem(): Promise<string> {
    const item = await getRawItemRepository().create({
      sourceType: "rss",
      sourceUrl: "https://example.com/a",
      title: "Origem",
      summary: null,
      publishedAt: null,
      tags: ["react"],
    });
    await getRawItemRepository().queue(item.id);
    return item.id;
  }

  it("Deve consumir o RawItem (queued→ideated) e criar a proposta", async () => {
    // Arrange
    const rawItemId = await seedQueuedRawItem();

    // Act
    const result = await submitProposal(withCurationTransaction, {
      ...proposalInput,
      rawItemId,
    });

    // Assert
    expect(result.ok).toBe(true);
    expect((await getRawItemRepository().findById(rawItemId))?.status).toBe(
      "ideated",
    );
    expect(await getProposalRepository().findAll()).toHaveLength(1);
  });

  it("Deve retornar conflict e não criar proposta quando o RawItem não está queued", async () => {
    // Arrange: item recém-criado (status 'new', não 'queued')
    const item = await getRawItemRepository().create({
      sourceType: "rss",
      sourceUrl: "https://example.com/b",
      title: "Nova",
      summary: null,
      publishedAt: null,
      tags: [],
    });

    // Act
    const result = await submitProposal(withCurationTransaction, {
      ...proposalInput,
      rawItemId: item.id,
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(await getProposalRepository().findAll()).toHaveLength(0);
    expect((await getRawItemRepository().findById(item.id))?.status).toBe(
      "new",
    );
  });

  it("Deve criar a proposta sem consumir nada quando rawItemId é null", async () => {
    // Act
    const result = await submitProposal(withCurationTransaction, {
      ...proposalInput,
      rawItemId: null,
    });

    // Assert
    expect(result.ok && result.proposal.status).toBe("pending");
    expect(await getProposalRepository().findAll()).toHaveLength(1);
  });
});

describe("Dado o resubmitProposal / resubmitDraft (G16)", () => {
  beforeEach(truncateAllTables);

  it("Deve reenfileirar a proposta (revision_requested→pending) limpando a revisão", async () => {
    // Arrange
    const created = await getProposalRepository().create(proposalInput);
    await getProposalRepository().requestRevision(created.id, "Ajuste");

    // Act
    const result = await resubmitProposal(getProposalRepository(), created.id);

    // Assert
    expect(result.ok && result.entity.status).toBe("pending");
    expect(result.ok && result.entity.revisionNotes).toBeNull();
  });

  it("Deve retornar conflict ao reenviar uma proposta fora de revision_requested", async () => {
    // Arrange: proposta pendente (não em revision_requested)
    const created = await getProposalRepository().create(proposalInput);

    // Act
    const result = await resubmitProposal(getProposalRepository(), created.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve reenfileirar o rascunho (edit_requested→pending) limpando as notas", async () => {
    // Arrange
    const proposalId = await seedProposalId();
    const created = await getDraftRepository().create({
      proposalId,
      title: "Título",
      slug: "meu-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    });
    await getDraftRepository().requestEdit(created.id, "Revise");

    // Act
    const result = await resubmitDraft(getDraftRepository(), created.id);

    // Assert
    expect(result.ok && result.entity.status).toBe("pending");
    expect(result.ok && result.entity.editNotes).toBeNull();
  });

  it("Deve retornar conflict ao reenviar um rascunho fora de edit_requested", async () => {
    // Arrange
    const proposalId = await seedProposalId();
    const created = await getDraftRepository().create({
      proposalId,
      title: "Título",
      slug: "meu-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    });

    // Act
    const result = await resubmitDraft(getDraftRepository(), created.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});

describe("Dado o submitDraft (consumo G2/G3)", () => {
  beforeEach(truncateAllTables);

  function draftFor(proposalId: string): CreateDraftInput {
    return {
      proposalId,
      title: "Título",
      slug: "meu-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    };
  }

  async function seedApprovedProposal(): Promise<string> {
    const proposal = await getProposalRepository().create(proposalInput);
    await getProposalRepository().approve(proposal.id);
    return proposal.id;
  }

  it("Deve consumir o Proposal (approved→drafted) e criar o draft", async () => {
    // Arrange
    const proposalId = await seedApprovedProposal();

    // Act
    const result = await submitDraft(
      withCurationTransaction,
      draftFor(proposalId),
    );

    // Assert
    expect(result.ok).toBe(true);
    expect((await getProposalRepository().findById(proposalId))?.status).toBe(
      "drafted",
    );
    expect(await getDraftRepository().findAll()).toHaveLength(1);
  });

  it("Deve retornar conflict e não criar draft quando o Proposal não está approved", async () => {
    // Arrange: proposta pendente (não aprovada)
    const proposal = await getProposalRepository().create(proposalInput);

    // Act
    const result = await submitDraft(
      withCurationTransaction,
      draftFor(proposal.id),
    );

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(await getDraftRepository().findAll()).toHaveLength(0);
    expect((await getProposalRepository().findById(proposal.id))?.status).toBe(
      "pending",
    );
  });
});

const approvedDraftContent: Omit<CreateDraftInput, "proposalId"> = {
  title: "RSC Mental Model",
  slug: "rsc-mental-model-pub",
  content: `# corpo ${"palavra ".repeat(210)}`,
  excerpt: "Resumo do artigo",
  tags: ["React", "Next.js"],
  category: "dev",
  coverImagePrompt: null,
};

describe("Dado o publishDraft (§2.5 G7)", () => {
  beforeEach(truncateAllTables);
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function seedApprovedDraft(
    overrides: Partial<CreateDraftInput> = {},
  ): Promise<string> {
    const proposalId = await seedProposalId();
    const draft = await getDraftRepository().create({
      ...approvedDraftContent,
      proposalId,
      ...overrides,
    });
    await getDraftRepository().approve(draft.id);
    return draft.id;
  }

  it("Deve criar o post e publicar o draft quando aprovado e slug livre", async () => {
    // Arrange
    const draftId = await seedApprovedDraft();

    // Act
    const result = await publishDraft(withPublishTransaction, draftId);

    // Assert
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.status).toBe("published");
    expect(result.draft.publishedPostId).toBe(result.post.id);
    expect(await getPostRepository().findAll()).toHaveLength(1);
    expect((await getDraftRepository().findById(draftId))?.status).toBe(
      "published",
    );
  });

  it("Deve derivar readMin estimado a partir da contagem de palavras (mínimo 1)", async () => {
    // Arrange: short content (fewer than 200 words)
    const draftId = await seedApprovedDraft({
      slug: "curto",
      content: "curto",
    });

    // Act
    const result = await publishDraft(withPublishTransaction, draftId);

    // Assert
    expect(result.ok && result.post.readMin).toBe(1);
  });

  it("Deve retornar conflict quando o draft não está approved", async () => {
    // Arrange: draft still in 'pending'
    const proposalId = await seedProposalId();
    const draft = await getDraftRepository().create({
      ...approvedDraftContent,
      proposalId,
    });

    // Act
    const result = await publishDraft(withPublishTransaction, draft.id);

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(await getPostRepository().findAll()).toHaveLength(0);
  });

  it("Deve retornar conflict quando o draftId não existe", async () => {
    const result = await publishDraft(
      withPublishTransaction,
      "99999999-9999-4999-8999-999999999999",
    );
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve retornar slug_taken quando o slug já existe nos posts", async () => {
    // Arrange: pre-existing post with the same slug
    await getPostRepository().create({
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
    const result = await publishDraft(withPublishTransaction, draftId);

    // Assert
    expect(result).toEqual({ ok: false, reason: "slug_taken" });
    expect(await getPostRepository().findAll()).toHaveLength(1); // no new post added
  });

  it("Deve retornar invalid_category quando a categoria do draft não é uma CategoryKey válida", async () => {
    // Arrange: approved draft with a free-text category not in the enum
    const draftId = await seedApprovedDraft({
      slug: "cat-invalida",
      category: "nao-existe",
    });

    // Act
    const result = await publishDraft(withPublishTransaction, draftId);

    // Assert
    expect(result).toEqual({ ok: false, reason: "invalid_category" });
    expect(await getPostRepository().findAll()).toHaveLength(0);
  });

  it("Deve retornar conflict quando o CAS de publish falha após criar o post (concorrência)", async () => {
    // Arrange: an approved draft, but a runner whose publish loses the race
    // (CAS miss → undefined) even though findById still sees it as approved.
    const draftId = await seedApprovedDraft({ slug: "corrida" });
    vi.spyOn(
      PostgresDraftRepository.prototype,
      "publish",
    ).mockResolvedValueOnce(undefined);

    // Act
    const result = await publishDraft(withPublishTransaction, draftId);

    // Assert: the Post was created in this tx and the publish CAS missed, but
    // publishDraft returns the conflict as a value (not a throw) — so the
    // transaction still commits the Post. This mirrors production: the caller
    // maps this outcome to 409 regardless.
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });

  it("Deve retornar slug_taken quando o INSERT perde a corrida (UNIQUE 23505)", async () => {
    // Arrange: slug livre no pre-check, mas o INSERT colide com a constraint
    // (outro publish concorrente criou o mesmo slug nesse meio-tempo).
    const draftId = await seedApprovedDraft({ slug: "corrida-slug" });
    vi.spyOn(PostgresPostRepository.prototype, "create").mockRejectedValueOnce(
      Object.assign(new Error("duplicate key value"), { code: "23505" }),
    );

    // Act
    const result = await publishDraft(withPublishTransaction, draftId);

    // Assert: a violação de UNIQUE vira slug_taken, não um 500.
    expect(result).toEqual({ ok: false, reason: "slug_taken" });
  });

  it("Deve propagar erros que não são violação de UNIQUE", async () => {
    // Arrange
    const draftId = await seedApprovedDraft({ slug: "erro-real" });
    vi.spyOn(PostgresPostRepository.prototype, "create").mockRejectedValueOnce(
      new Error("db down"),
    );

    // Act & Assert
    await expect(publishDraft(withPublishTransaction, draftId)).rejects.toThrow(
      "db down",
    );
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
