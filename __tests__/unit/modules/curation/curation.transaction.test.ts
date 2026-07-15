// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { withCurationTransaction } from "@/modules/curation/data/curation.transaction";
import { PostgresDraftRepository } from "@/modules/curation/data/draft.repository";
import {
  getProposalRepository,
  PostgresProposalRepository,
} from "@/modules/curation/data/proposal.repository";
import {
  getRawItemRepository,
  PostgresRawItemRepository,
} from "@/modules/curation/data/raw-item.repository";
import type { CreateRawItemInput } from "@/modules/curation/domain/curation.types";
import { truncateAllTables } from "../../../setup/test-db";

const rawItemInput: CreateRawItemInput = {
  sourceType: "rss",
  sourceUrl: "https://example.com/tx",
  title: "Título",
  summary: null,
  publishedAt: null,
  tags: [],
};

describe("Dado o withCurationTransaction", () => {
  beforeEach(truncateAllTables);

  it("Deve expor repositórios Postgres compartilhando a mesma transação", async () => {
    // Act + Assert
    await withCurationTransaction(async (tx) => {
      expect(tx.rawItems).toBeInstanceOf(PostgresRawItemRepository);
      expect(tx.proposals).toBeInstanceOf(PostgresProposalRepository);
      expect(tx.drafts).toBeInstanceOf(PostgresDraftRepository);
      return undefined;
    });
  });

  it("Deve commitar todas as escritas quando o work resolve sem erro", async () => {
    // Arrange
    const created = await getRawItemRepository().create(rawItemInput);

    // Act
    const proposalId = await withCurationTransaction(async (tx) => {
      await tx.rawItems.queue(created.id);
      const proposal = await tx.proposals.create({
        rawItemId: created.id,
        title: "T",
        angle: "A",
        targetAudience: "Devs",
        outline: ["um", "dois"],
      });
      return proposal.id;
    });

    // Assert: escritas visíveis fora da transação (commit real)
    expect((await getRawItemRepository().findById(created.id))?.status).toBe(
      "queued",
    );
    expect((await getProposalRepository().findById(proposalId))?.id).toBe(
      proposalId,
    );
  });

  it("Deve retornar conflict e não gravar nada quando o CAS falha dentro da transação", async () => {
    // Arrange: item ainda 'new' (não queued) — ideate exige 'queued'
    const created = await getRawItemRepository().create(rawItemInput);

    // Act
    const result = await withCurationTransaction(async (tx) => {
      const consumed = await tx.rawItems.ideate(created.id);
      if (!consumed) {
        return { ok: false as const, reason: "conflict" as const };
      }
      await tx.proposals.create({
        rawItemId: created.id,
        title: "T",
        angle: "A",
        targetAudience: "Devs",
        outline: ["um", "dois"],
      });
      return { ok: true as const };
    });

    // Assert
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect((await getRawItemRepository().findById(created.id))?.status).toBe(
      "new",
    );
    expect(await getProposalRepository().findAll()).toHaveLength(0);
  });

  it("Deve reverter todas as escritas quando o work lança erro (rollback, spec B2)", async () => {
    // Arrange
    const created = await getRawItemRepository().create(rawItemInput);

    // Act + Assert
    await expect(
      withCurationTransaction(async (tx) => {
        await tx.rawItems.queue(created.id);
        await tx.proposals.create({
          rawItemId: created.id,
          title: "T",
          angle: "A",
          targetAudience: "Devs",
          outline: ["um", "dois"],
        });
        throw new Error("boom mid-transaction");
      }),
    ).rejects.toThrow("boom mid-transaction");

    // Assert: nem a mudança de status nem a proposta persistiram
    expect((await getRawItemRepository().findById(created.id))?.status).toBe(
      "new",
    );
    expect(await getProposalRepository().findAll()).toHaveLength(0);
  });
});
