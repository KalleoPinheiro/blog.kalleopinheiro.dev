// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  getDraftRepository,
  PostgresDraftRepository,
} from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import type { CreateDraftInput } from "@/modules/curation/domain/curation.types";
import { createMockPost } from "@/modules/posts/data/post.mock";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import { truncateAllTables } from "../../../setup/test-db";

const MISSING_ID = "99999999-9999-4999-8999-999999999999";

/** Drafts require a real Proposal row (FK, spec §1.3) — seeds one per test. */
async function seedProposalId(): Promise<string> {
  const proposal = await getProposalRepository().create({
    rawItemId: null,
    title: "Origem",
    angle: "Ângulo",
    targetAudience: "Devs",
    outline: ["Intro", "Corpo"],
  });
  return proposal.id;
}

/** `publish` sets a FK to a real Post row (spec §1.3) — seeds one per test. */
async function seedPostId(): Promise<string> {
  const mock = createMockPost();
  const post = await getPostRepository().create({
    slug: mock.slug,
    category: mock.category,
    title: mock.title,
    excerpt: mock.excerpt,
    date: mock.date,
    readMin: mock.readMin,
    author: mock.author,
    featured: mock.featured,
    tags: mock.tags,
  });
  return post.id;
}

describe("Dado o PostgresDraftRepository", () => {
  let input: CreateDraftInput;

  beforeEach(async () => {
    await truncateAllTables();
    input = {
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

  it("Deve retornar o adapter Postgres via getDraftRepository", () => {
    // Act + Assert
    expect(getDraftRepository()).toBeInstanceOf(PostgresDraftRepository);
  });

  it("Deve criar um rascunho 'pending' com campos de revisão/publicação nulos", async () => {
    // Act
    const created = await getDraftRepository().create(input);

    // Assert
    expect(created.status).toBe("pending");
    expect(created.editNotes).toBeNull();
    expect(created.approvedAt).toBeNull();
    expect(created.publishedPostId).toBeNull();
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve recuperar um rascunho pelo id", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);

    // Act + Assert
    expect(await getDraftRepository().findById(created.id)).toEqual(created);
  });

  it("Deve aprovar registrando approvedAt", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);

    // Act
    const approved = await getDraftRepository().approve(created.id);

    // Assert
    expect(approved?.status).toBe("approved");
    expect(approved?.approvedAt).not.toBeNull();
  });

  it("Deve solicitar edição guardando as notas", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);

    // Act
    const edit = await getDraftRepository().requestEdit(
      created.id,
      "Revise a intro",
    );

    // Assert
    expect(edit?.status).toBe("edit_requested");
    expect(edit?.editNotes).toBe("Revise a intro");
  });

  it("Deve limpar editNotes ao reenviar (reset G16)", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);
    await getDraftRepository().requestEdit(created.id, "Revise");

    // Act
    const resubmitted = await getDraftRepository().resubmit(created.id);

    // Assert
    expect(resubmitted?.status).toBe("pending");
    expect(resubmitted?.editNotes).toBeNull();
  });

  it("Deve publicar a partir de approved fixando publishedPostId", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);
    await getDraftRepository().approve(created.id);
    const postId = await seedPostId();

    // Act
    const published = await getDraftRepository().publish(created.id, postId);

    // Assert
    expect(published?.status).toBe("published");
    expect(published?.publishedPostId).toBe(postId);
  });

  it("Deve retornar undefined em CAS miss (publish fora de approved)", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);
    const postId = await seedPostId();

    // Act + Assert: publish exige 'approved'; ainda está 'pending'
    expect(
      await getDraftRepository().publish(created.id, postId),
    ).toBeUndefined();
  });

  it("Deve retornar undefined ao transicionar id inexistente", async () => {
    // Act + Assert
    expect(await getDraftRepository().approve(MISSING_ID)).toBeUndefined();
  });

  it("Deve encontrar o rascunho pelo publishedPostId (Fase 5 retry lookup)", async () => {
    // Arrange
    const created = await getDraftRepository().create(input);
    await getDraftRepository().approve(created.id);
    const postId = await seedPostId();
    await getDraftRepository().publish(created.id, postId);

    // Act
    const found = await getDraftRepository().findByPublishedPostId(postId);

    // Assert
    expect(found?.id).toBe(created.id);
  });

  it("Deve retornar undefined quando nenhum rascunho publicou esse post", async () => {
    // Arrange
    const postId = await seedPostId();

    // Act + Assert
    expect(
      await getDraftRepository().findByPublishedPostId(postId),
    ).toBeUndefined();
  });
});
