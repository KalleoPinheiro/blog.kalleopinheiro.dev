// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { applyNotificationAction } from "@/modules/curation/api/curation.controller";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import type {
  CreateDraftInput,
  CreateProposalInput,
} from "@/modules/curation/domain/curation.types";
import { truncateAllTables } from "../../../setup/test-db";

const proposalInput: CreateProposalInput = {
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
};

describe("Dado o applyNotificationAction (Phase E)", () => {
  let draftInput: CreateDraftInput;
  let repositories: {
    proposals: ReturnType<typeof getProposalRepository>;
    drafts: ReturnType<typeof getDraftRepository>;
  };

  beforeEach(async () => {
    await truncateAllTables();
    const proposalForDraft =
      await getProposalRepository().create(proposalInput);
    draftInput = {
      proposalId: proposalForDraft.id,
      title: "Título",
      slug: "meu-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    };
    repositories = {
      proposals: getProposalRepository(),
      drafts: getDraftRepository(),
    };
  });

  it("Deve aprovar a proposta quando kind=proposal e action=approve", async () => {
    // Arrange
    const proposal = await getProposalRepository().create(proposalInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "proposal",
      id: proposal.id,
      action: "approve",
    });

    // Assert
    expect(result).toEqual({ ok: true });
    expect((await getProposalRepository().findById(proposal.id))?.status).toBe(
      "approved",
    );
  });

  it("Deve rejeitar a proposta quando kind=proposal e action=reject", async () => {
    // Arrange
    const proposal = await getProposalRepository().create(proposalInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "proposal",
      id: proposal.id,
      action: "reject",
    });

    // Assert
    expect(result).toEqual({ ok: true });
    expect((await getProposalRepository().findById(proposal.id))?.status).toBe(
      "rejected",
    );
  });

  it("Deve aprovar o draft quando kind=draft e action=approve", async () => {
    // Arrange
    const draft = await getDraftRepository().create(draftInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "draft",
      id: draft.id,
      action: "approve",
    });

    // Assert
    expect(result).toEqual({ ok: true });
    expect((await getDraftRepository().findById(draft.id))?.status).toBe(
      "approved",
    );
  });

  it("Deve retornar unsupported quando se tenta rejeitar um draft", async () => {
    // Arrange
    const draft = await getDraftRepository().create(draftInput);

    // Act
    const result = await applyNotificationAction(repositories, {
      kind: "draft",
      id: draft.id,
      action: "reject",
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "unsupported" });
    expect((await getDraftRepository().findById(draft.id))?.status).toBe(
      "pending",
    );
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
