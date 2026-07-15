// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  getDraftRepository,
  PostgresDraftRepository,
} from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { withPublishTransaction } from "@/modules/curation/data/publish.transaction";
import type { CreateDraftInput } from "@/modules/curation/domain/curation.types";
import {
  getPostRepository,
  PostgresPostRepository,
} from "@/modules/posts/data/post.repository";
import { truncateAllTables } from "../../../setup/test-db";

/** Publishing requires an approved Draft (FK proposalId + CAS precondition). */
async function seedApprovedDraft(
  overrides: Partial<CreateDraftInput> = {},
): Promise<string> {
  const proposal = await getProposalRepository().create({
    rawItemId: null,
    title: "Origem",
    angle: "Ângulo",
    targetAudience: "Devs",
    outline: ["Intro", "Corpo"],
  });
  const draft = await getDraftRepository().create({
    proposalId: proposal.id,
    title: "Título",
    slug: "titulo-publicavel",
    content: "conteúdo",
    excerpt: "resumo",
    tags: ["ts"],
    category: "dev",
    coverImagePrompt: null,
    ...overrides,
  });
  await getDraftRepository().approve(draft.id);
  return draft.id;
}

describe("Dado o withPublishTransaction", () => {
  beforeEach(truncateAllTables);

  it("Deve expor repositórios Postgres compartilhando a mesma transação", async () => {
    // Act + Assert
    await withPublishTransaction(async (tx) => {
      expect(tx.drafts).toBeInstanceOf(PostgresDraftRepository);
      expect(tx.posts).toBeInstanceOf(PostgresPostRepository);
      return undefined;
    });
  });

  it("Deve commitar o Post criado e o Draft publicado quando o work resolve sem erro", async () => {
    // Arrange
    const draftId = await seedApprovedDraft();

    // Act
    const postId = await withPublishTransaction(async (tx) => {
      const post = await tx.posts.create({
        slug: "titulo-publicavel",
        category: "dev",
        title: "Título",
        excerpt: "resumo",
        date: "01 Jan 2026",
        readMin: 1,
        author: "Autor",
        tags: [],
      });
      await tx.drafts.publish(draftId, post.id);
      return post.id;
    });

    // Assert: visível fora da transação (commit real)
    expect((await getPostRepository().findById(postId))?.id).toBe(postId);
    expect((await getDraftRepository().findById(draftId))?.status).toBe(
      "published",
    );
  });

  it("Deve retornar conflict e não criar o Post quando o Draft não está approved", async () => {
    // Arrange: draft ainda pending
    const proposal = await getProposalRepository().create({
      rawItemId: null,
      title: "Origem",
      angle: "Ângulo",
      targetAudience: "Devs",
      outline: ["Intro", "Corpo"],
    });
    const pendingDraft = await getDraftRepository().create({
      proposalId: proposal.id,
      title: "Título",
      slug: "ainda-pendente",
      content: "conteúdo",
      excerpt: "resumo",
      tags: [],
      category: "dev",
      coverImagePrompt: null,
    });

    // Act
    const result = await withPublishTransaction(async (tx) => {
      const draft = await tx.drafts.findById(pendingDraft.id);
      if (!draft || draft.status !== "approved") {
        return { ok: false as const, reason: "conflict" as const };
      }
      await tx.posts.create({
        slug: draft.slug,
        category: "dev",
        title: draft.title,
        excerpt: draft.excerpt,
        date: "01 Jan 2026",
        readMin: 1,
        author: "Autor",
        tags: [],
      });
      return { ok: true as const };
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(
      await getPostRepository().findBySlug("ainda-pendente"),
    ).toBeUndefined();
  });

  it("Deve reverter o Post criado quando o work lança erro (rollback, spec §2.5)", async () => {
    // Arrange
    const draftId = await seedApprovedDraft({ slug: "rollback-slug" });

    // Act + Assert
    await expect(
      withPublishTransaction(async (tx) => {
        await tx.posts.create({
          slug: "rollback-slug",
          category: "dev",
          title: "Título",
          excerpt: "resumo",
          date: "01 Jan 2026",
          readMin: 1,
          author: "Autor",
          tags: [],
        });
        throw new Error("boom mid-transaction");
      }),
    ).rejects.toThrow("boom mid-transaction");

    // Assert: o Post não persistiu e o Draft segue approved (não publicado)
    expect(
      await getPostRepository().findBySlug("rollback-slug"),
    ).toBeUndefined();
    expect((await getDraftRepository().findById(draftId))?.status).toBe(
      "approved",
    );
  });
});
