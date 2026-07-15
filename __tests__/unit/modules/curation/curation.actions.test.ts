// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache:
    <TArgs extends unknown[], TResult>(
      fn: (...args: TArgs) => Promise<TResult>,
    ) =>
    (...args: TArgs) =>
      fn(...args),
}));
vi.mock("@/modules/auth/services/session", () => ({ readSession: vi.fn() }));
// Mock the cover-image service so the post-commit side effect never hits the
// network. generateCoverImage is a no-op stub for every publish test.
vi.mock("@/modules/curation/services/cover-image.service", () => ({
  createPollinationsCoverImageGenerator: vi.fn(() => vi.fn()),
  generateCoverImage: vi.fn(),
}));
// Same for the LinkedIn cross-post — defaults to "not configured".
vi.mock("@/modules/curation/services/linkedin.service", () => ({
  isLinkedInConfigured: vi.fn(() => false),
  createLinkedInPoster: vi.fn(() => vi.fn()),
  crossPostToLinkedIn: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { readSession } from "@/modules/auth/services/session";
import {
  approveDraftAction,
  approveProposalAction,
  discardRawItemAction,
  publishDraftAction,
  rejectProposalAction,
  requestDraftEditAction,
  requestProposalRevisionAction,
  retryPublishSideEffectsAction,
} from "@/modules/curation/actions/curation.actions";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
  CreateRawItemInput,
} from "@/modules/curation/domain/curation.types";
import { generateCoverImage } from "@/modules/curation/services/cover-image.service";
import {
  crossPostToLinkedIn,
  isLinkedInConfigured,
} from "@/modules/curation/services/linkedin.service";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import { HOME_POSTS_CACHE_TAG } from "@/modules/posts/services/home-posts-cache";
import { truncateAllTables } from "../../../setup/test-db";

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

// `proposalId` is a FK (spec §1.3) — refilled every test (below) with a real,
// seeded Proposal id (Drafts don't need it to be unique, so one shared
// Proposal backs every `draftInput`-based draft in a given test).
const draftInput: CreateDraftInput = {
  proposalId: "",
  title: "Título",
  slug: "rascunho-acao",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
};

const MISSING_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(async () => {
  sessionMock.mockReset();
  // Clear call history on the side-effect mocks so per-test assertions about
  // whether they were invoked don't see calls leaked from earlier tests.
  vi.mocked(generateCoverImage).mockClear();
  vi.mocked(crossPostToLinkedIn).mockClear();
  await truncateAllTables();
  const proposal = await getProposalRepository().create(proposalInput);
  draftInput.proposalId = proposal.id;
});

// Unstub any env overrides (e.g. SITE_URL) so they never leak between tests,
// even if a test throws before its own cleanup.
afterEach(() => {
  vi.unstubAllEnvs();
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

const rawItemInput: CreateRawItemInput = {
  sourceType: "rss",
  sourceUrl: "https://example.com/discard-action",
  title: "Item para descartar",
  summary: null,
  publishedAt: null,
  tags: [],
};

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

describe("Dado o discardRawItemAction", () => {
  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await discardRawItemAction(MISSING_ID)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve descartar quando admin e o item está 'new'", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getRawItemRepository().create(rawItemInput);
    expect(await discardRawItemAction(created.id)).toEqual({ success: true });
  });

  it("Deve retornar conflito quando o item não está no estado esperado", async () => {
    sessionMock.mockResolvedValue(admin);
    const result = await discardRawItemAction(MISSING_ID);
    expect(result.success).toBe(false);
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

describe("Dado o publishDraftAction", () => {
  async function seedApprovedDraft(slug: string): Promise<string> {
    const repo = getDraftRepository();
    const created = await repo.create({ ...draftInput, slug });
    await repo.approve(created.id);
    return created.id;
  }

  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await publishDraftAction(MISSING_ID)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve publicar quando admin e o rascunho está approved", async () => {
    sessionMock.mockResolvedValue(admin);
    const id = await seedApprovedDraft("publicar-acao-ok");
    expect(await publishDraftAction(id)).toEqual({ success: true });
  });

  it("Deve invalidar o cache da home (P1, Fase 10) ao publicar", async () => {
    sessionMock.mockResolvedValue(admin);
    vi.mocked(revalidateTag).mockClear();
    const id = await seedApprovedDraft("publicar-acao-cache");
    await publishDraftAction(id);
    expect(revalidateTag).toHaveBeenCalledWith(HOME_POSTS_CACHE_TAG, "max");
  });

  it("Deve disparar a geração de cover image ao publicar", async () => {
    sessionMock.mockResolvedValue(admin);
    const id = await seedApprovedDraft("publicar-acao-cover");

    const result = await publishDraftAction(id);

    expect(result).toEqual({ success: true });
    expect(generateCoverImage).toHaveBeenCalledWith(
      expect.objectContaining({
        post: expect.objectContaining({ slug: "publicar-acao-cover" }),
        coverImagePrompt: null,
      }),
    );
  });

  it("Deve cross-postar no LinkedIn quando configurado", async () => {
    sessionMock.mockResolvedValue(admin);
    vi.mocked(isLinkedInConfigured).mockReturnValueOnce(true);
    vi.stubEnv("SITE_URL", "https://blog.dev/");
    const id = await seedApprovedDraft("publicar-acao-linkedin");

    const result = await publishDraftAction(id);

    expect(result).toEqual({ success: true });
    expect(crossPostToLinkedIn).toHaveBeenCalledWith(
      expect.objectContaining({
        post: expect.objectContaining({ slug: "publicar-acao-linkedin" }),
        postUrl: "https://blog.dev/posts/publicar-acao-linkedin",
      }),
    );
  });

  it("Deve pular o cross-post quando SITE_URL não está definido", async () => {
    sessionMock.mockResolvedValue(admin);
    vi.mocked(isLinkedInConfigured).mockReturnValueOnce(true);
    vi.stubEnv("SITE_URL", "");
    const id = await seedApprovedDraft("publicar-acao-sem-site");

    const result = await publishDraftAction(id);

    // Publication still succeeds, but no localhost link is shared.
    expect(result).toEqual({ success: true });
    expect(crossPostToLinkedIn).not.toHaveBeenCalled();
  });

  it("Deve retornar conflito quando o rascunho não está approved", async () => {
    sessionMock.mockResolvedValue(admin);
    const created = await getDraftRepository().create({
      ...draftInput,
      slug: "publicar-acao-pending",
    });
    const result = await publishDraftAction(created.id);
    expect(result).toEqual({
      success: false,
      error: "Conflito: o rascunho não está aprovado",
    });
  });

  it("Deve avisar quando o slug já existe nos posts", async () => {
    sessionMock.mockResolvedValue(admin);
    await getPostRepository().create({
      slug: "publicar-acao-dup",
      category: "dev",
      title: "Existente",
      excerpt: "resumo",
      date: "10 Jun 2026",
      readMin: 5,
      author: "Kalleo Pinheiro",
      tags: [],
    });
    const id = await seedApprovedDraft("publicar-acao-dup");
    expect(await publishDraftAction(id)).toEqual({
      success: false,
      error: "O slug já está em uso por outro post",
    });
  });
});

describe("Dado o retryPublishSideEffectsAction", () => {
  async function seedApprovedDraft(slug: string): Promise<string> {
    const repo = getDraftRepository();
    const created = await repo.create({ ...draftInput, slug });
    await repo.approve(created.id);
    return created.id;
  }

  it("Deve negar quando não há sessão admin", async () => {
    sessionMock.mockResolvedValue(null);
    expect(await retryPublishSideEffectsAction(MISSING_ID)).toEqual({
      success: false,
      error: "Não autorizado",
    });
  });

  it("Deve retornar erro quando o post não existe", async () => {
    sessionMock.mockResolvedValue(admin);
    expect(await retryPublishSideEffectsAction(MISSING_ID)).toEqual({
      success: false,
      error: "Post não encontrado",
    });
  });

  it("Deve re-executar os efeitos colaterais para um post já publicado", async () => {
    sessionMock.mockResolvedValue(admin);
    vi.mocked(isLinkedInConfigured).mockReturnValue(true);
    vi.stubEnv("SITE_URL", "https://blog.dev/");
    const draftId = await seedApprovedDraft("retry-side-effects");
    const publishResult = await publishDraftAction(draftId);
    expect(publishResult).toEqual({ success: true });
    vi.mocked(generateCoverImage).mockClear();
    vi.mocked(crossPostToLinkedIn).mockClear();
    const post = await getPostRepository().findBySlug("retry-side-effects");

    const result = await retryPublishSideEffectsAction(
      (post as { id: string }).id,
    );

    expect(result).toEqual({ success: true });
    expect(generateCoverImage).toHaveBeenCalledOnce();
    expect(crossPostToLinkedIn).toHaveBeenCalledOnce();
    vi.mocked(isLinkedInConfigured).mockReturnValue(false);
  });

  it("Deve invalidar o cache da home (P1, Fase 10) ao reexecutar", async () => {
    sessionMock.mockResolvedValue(admin);
    const draftId = await seedApprovedDraft("retry-cache-invalidation");
    await publishDraftAction(draftId);
    const post = await getPostRepository().findBySlug(
      "retry-cache-invalidation",
    );
    vi.mocked(revalidateTag).mockClear();

    await retryPublishSideEffectsAction((post as { id: string }).id);

    expect(revalidateTag).toHaveBeenCalledWith(HOME_POSTS_CACHE_TAG, "max");
  });
});
