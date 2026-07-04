import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Draft,
  Proposal,
  RawItem,
} from "@/modules/curation/domain/curation.types";

vi.mock("@/modules/curation/api/curation.controller", () => ({
  listProposals: vi.fn(),
  listDrafts: vi.fn(),
  listRawItems: vi.fn(),
}));
vi.mock("@/modules/curation/data/proposal.repository", () => ({
  getProposalRepository: () => ({}),
}));
vi.mock("@/modules/curation/data/draft.repository", () => ({
  getDraftRepository: () => ({}),
}));
vi.mock("@/modules/curation/data/raw-item.repository", () => ({
  getRawItemRepository: () => ({}),
}));
vi.mock("@/modules/posts/data/post.repository", () => ({
  getPostRepository: () => ({ findAll: async () => [] }),
}));
vi.mock("@/modules/curation/services/linkedin.service", () => ({
  isLinkedInConfigured: () => false,
}));
vi.mock("@/components/admin/RawItemReviewActions", () => ({
  RawItemReviewActions: () => null,
}));
vi.mock("@/components/admin/ProposalReviewActions", () => ({
  ProposalReviewActions: () => null,
}));
vi.mock("@/components/admin/DraftReviewActions", () => ({
  DraftReviewActions: () => null,
}));
vi.mock("@/components/admin/DraftPublishActions", () => ({
  DraftPublishActions: ({ id }: { id: string }) => (
    <button type="button" data-testid={`publish-${id}`}>
      publicar
    </button>
  ),
}));
vi.mock("@/components/admin/RetrySideEffectsAction", () => ({
  RetrySideEffectsAction: () => null,
}));

import CurationQueuePage from "@/app/admin/curation/page";
import {
  listDrafts,
  listProposals,
  listRawItems,
} from "@/modules/curation/api/curation.controller";

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function rawItem(n: number): RawItem {
  return {
    id: uuid(n),
    sourceType: "devto",
    sourceUrl: `https://dev.to/artigo-${n}`,
    title: `Item bruto ${n}`,
    summary: null,
    publishedAt: null,
    tags: [],
    status: "queued",
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
  };
}

function proposal(n: number): Proposal {
  return {
    id: uuid(1000 + n),
    rawItemId: null,
    title: `Proposta ${n}`,
    angle: "Ângulo",
    targetAudience: "Devs",
    outline: ["Intro", "Corpo"],
    status: "pending",
    revisionNotes: null,
    reviewedAt: null,
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
  };
}

function draft(n: number): Draft {
  return {
    id: uuid(2000 + n),
    proposalId: uuid(1000 + n),
    title: `Rascunho ${n}`,
    slug: `rascunho-${n}`,
    content: "# corpo",
    excerpt: "resumo",
    tags: [],
    category: "dev",
    coverImagePrompt: null,
    status: "pending",
    editNotes: null,
    approvedAt: null,
    publishedPostId: null,
    coverImageUrl: null,
    createdAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
  };
}

async function renderPage() {
  render(await CurationQueuePage());
}

beforeEach(() => {
  vi.mocked(listProposals).mockResolvedValue([proposal(1)]);
  vi.mocked(listDrafts).mockResolvedValue([draft(1)]);
  vi.mocked(listRawItems).mockResolvedValue([rawItem(1)]);
});

describe("Dado a página da fila de curadoria", () => {
  it("Deve exibir propostas e rascunhos antes dos itens brutos", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    const proposalsIdx = headings.indexOf("Propostas pendentes");
    const draftsIdx = headings.indexOf("Rascunhos pendentes");
    const rawIdx = headings.indexOf("Itens brutos");
    expect(proposalsIdx).toBeGreaterThanOrEqual(0);
    expect(draftsIdx).toBeGreaterThan(proposalsIdx);
    expect(rawIdx).toBeGreaterThan(draftsIdx);
  });

  it("Deve limitar os itens brutos exibidos a 10", async () => {
    // Arrange
    const items = Array.from({ length: 25 }, (_, i) => rawItem(i + 1));
    vi.mocked(listRawItems).mockResolvedValue(items);

    // Act
    await renderPage();

    // Assert
    expect(screen.getAllByText(/^Item bruto \d+$/)).toHaveLength(10);
    expect(screen.getByText("Item bruto 10")).toBeInTheDocument();
    expect(screen.queryByText("Item bruto 11")).not.toBeInTheDocument();
  });

  it("Deve indicar quantos itens brutos ficaram ocultos", async () => {
    // Arrange
    const items = Array.from({ length: 25 }, (_, i) => rawItem(i + 1));
    vi.mocked(listRawItems).mockResolvedValue(items);

    // Act
    await renderPage();

    // Assert
    expect(
      screen.getByText(/exibindo 10 de 25 itens brutos/i),
    ).toBeInTheDocument();
  });

  it("Deve listar rascunhos aprovados com ação de publicar", async () => {
    // Arrange
    const approved: Draft = {
      ...draft(2),
      status: "approved",
      approvedAt: "2026-07-03T03:44:16.000Z",
    };
    vi.mocked(listDrafts).mockResolvedValue([draft(1), approved]);

    // Act
    await renderPage();

    // Assert
    expect(
      screen.getByRole("heading", { name: /rascunhos aprovados/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId(`publish-${approved.id}`)).toBeInTheDocument();
  });

  it("Não deve exibir a seção de aprovados quando não há rascunho aprovado", async () => {
    // Arrange / Act
    await renderPage();

    // Assert
    expect(
      screen.queryByRole("heading", { name: /rascunhos aprovados/i }),
    ).not.toBeInTheDocument();
  });

  it("Não deve indicar itens ocultos quando há 10 ou menos", async () => {
    // Arrange
    const items = Array.from({ length: 10 }, (_, i) => rawItem(i + 1));
    vi.mocked(listRawItems).mockResolvedValue(items);

    // Act
    await renderPage();

    // Assert
    expect(screen.queryByText(/exibindo \d+ de/i)).not.toBeInTheDocument();
  });
});
