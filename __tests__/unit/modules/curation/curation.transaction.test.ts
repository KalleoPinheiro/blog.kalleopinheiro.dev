import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(),
}));

import {
  type CurationTransaction,
  withCurationTransaction,
} from "@/modules/curation/data/curation.transaction";
import {
  InMemoryProposalRepository,
  PostgresProposalRepository,
} from "@/modules/curation/data/proposal.repository";
import { PostgresRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { getDb } from "@/modules/shared/database/client";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(getDb).mockReset();
});

describe("Dado o withCurationTransaction", () => {
  it("Deve usar repositórios in-memory sobre os maps compartilhados (modo de teste)", async () => {
    // Arrange
    const db = getDatabase();
    db.proposals.clear();

    // Act
    const result = await withCurationTransaction(async (tx) => {
      expect(tx.proposals).toBeInstanceOf(InMemoryProposalRepository);
      return tx.proposals.create({
        rawItemId: null,
        title: "T",
        angle: "A",
        targetAudience: "Devs",
        outline: ["um", "dois"],
      });
    });

    // Assert: a escrita reflete no singleton in-memory
    expect(db.proposals.get(result.id)?.title).toBe("T");
  });

  it("Deve rodar dentro de getDb().transaction com adapters Postgres quando há DATABASE_URL", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");
    const fakeTx = {} as unknown;
    const transaction = vi.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn(fakeTx),
    );
    vi.mocked(getDb).mockReturnValue({ transaction } as never);

    let received: CurationTransaction | undefined;

    // Act
    await withCurationTransaction(async (tx) => {
      received = tx;
      return undefined;
    });

    // Assert
    expect(transaction).toHaveBeenCalledOnce();
    expect(received?.proposals).toBeInstanceOf(PostgresProposalRepository);
    expect(received?.rawItems).toBeInstanceOf(PostgresRawItemRepository);
  });
});
