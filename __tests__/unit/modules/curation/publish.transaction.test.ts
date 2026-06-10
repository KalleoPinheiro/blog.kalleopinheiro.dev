import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(),
}));

import {
  InMemoryDraftRepository,
  PostgresDraftRepository,
} from "@/modules/curation/data/draft.repository";
import {
  type PublishTransaction,
  withPublishTransaction,
} from "@/modules/curation/data/publish.transaction";
import {
  InMemoryPostRepository,
  PostgresPostRepository,
} from "@/modules/posts/data/post.repository";
import { getDb } from "@/modules/shared/database/client";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(getDb).mockReset();
});

describe("Dado o withPublishTransaction", () => {
  it("Deve usar repositórios in-memory sobre os maps compartilhados (modo de teste)", async () => {
    // Arrange
    const db = getDatabase();
    db.drafts.clear();

    // Act
    const result = await withPublishTransaction(async (tx) => {
      expect(tx.drafts).toBeInstanceOf(InMemoryDraftRepository);
      expect(tx.posts).toBeInstanceOf(InMemoryPostRepository);
      return tx.drafts.create({
        proposalId: "11111111-1111-4111-8111-111111111111",
        title: "T",
        slug: "t",
        content: "c",
        excerpt: "e",
        tags: [],
        category: "dev",
        coverImagePrompt: null,
      });
    });

    // Assert: a escrita reflete no singleton in-memory
    expect(db.drafts.get(result.id)?.title).toBe("T");
  });

  it("Deve rodar dentro de getDb().transaction com adapters Postgres quando há DATABASE_URL", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");
    const fakeTx = {} as unknown;
    const transaction = vi.fn((fn: (tx: unknown) => Promise<unknown>) =>
      fn(fakeTx),
    );
    vi.mocked(getDb).mockReturnValue({ transaction } as never);

    let received: PublishTransaction | undefined;

    // Act
    await withPublishTransaction(async (tx) => {
      received = tx;
      return undefined;
    });

    // Assert
    expect(transaction).toHaveBeenCalledOnce();
    expect(received?.drafts).toBeInstanceOf(PostgresDraftRepository);
    expect(received?.posts).toBeInstanceOf(PostgresPostRepository);
  });
});
