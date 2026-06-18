import { beforeEach, describe, expect, it } from "vitest";
import { applyNotificationAction } from "@/modules/curation/api/curation.controller";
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

describe("Dado o applyNotificationAction (Phase E)", () => {
  let proposals: InMemoryProposalRepository;
  let drafts: InMemoryDraftRepository;
  let repositories: {
    proposals: InMemoryProposalRepository;
    drafts: InMemoryDraftRepository;
  };

  beforeEach(() => {
    proposals = new InMemoryProposalRepository(new Map<string, Proposal>());
    drafts = new InMemoryDraftRepository(new Map<string, Draft>());
    repositories = { proposals, drafts };
  });

  it("Deve aprovar a proposta quando kind=proposal e action=approve", async () => {
    // Arrange
    const proposal = await proposals.create(proposalInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "proposal",
      id: proposal.id,
      action: "approve",
    });

    // Assert
    expect(result).toEqual({ ok: true });
    expect((await proposals.findById(proposal.id))?.status).toBe("approved");
  });

  it("Deve rejeitar a proposta quando kind=proposal e action=reject", async () => {
    // Arrange
    const proposal = await proposals.create(proposalInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "proposal",
      id: proposal.id,
      action: "reject",
    });

    // Assert
    expect(result).toEqual({ ok: true });
    expect((await proposals.findById(proposal.id))?.status).toBe("rejected");
  });

  it("Deve aprovar o draft quando kind=draft e action=approve", async () => {
    // Arrange
    const draft = await drafts.create(draftInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "draft",
      id: draft.id,
      action: "approve",
    });

    // Assert
    expect(result).toEqual({ ok: true });
    expect((await drafts.findById(draft.id))?.status).toBe("approved");
  });

  it("Deve retornar unsupported quando se tenta rejeitar um draft", async () => {
    // Arrange
    const draft = await drafts.create(draftInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "draft",
      id: draft.id,
      action: "reject",
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "unsupported" });
    expect((await drafts.findById(draft.id))?.status).toBe("pending");
  });

  it("Deve retornar conflict quando a proposta não está no estado esperado", async () => {
    // Arrange: a non-existent id never matches the pending CAS.
    const result = await applyNotificationAction(repositories, {
      kind: "proposal",
      id: "22222222-2222-4222-8222-222222222222",
      action: "approve",
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
  });
});
