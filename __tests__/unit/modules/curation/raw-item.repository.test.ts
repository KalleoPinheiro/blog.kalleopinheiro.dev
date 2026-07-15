// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  getRawItemRepository,
  PostgresRawItemRepository,
} from "@/modules/curation/data/raw-item.repository";
import type { CreateRawItemInput } from "@/modules/curation/domain/curation.types";
import { truncateAllTables } from "../../../setup/test-db";

const MISSING_ID = "99999999-9999-4999-8999-999999999999";

const input: CreateRawItemInput = {
  sourceType: "rss",
  sourceUrl: "https://example.com/a",
  title: "Título",
  summary: null,
  publishedAt: null,
  tags: ["react"],
};

describe("Dado o PostgresRawItemRepository", () => {
  beforeEach(truncateAllTables);

  it("Deve retornar o adapter Postgres via getRawItemRepository", () => {
    // Act + Assert
    expect(getRawItemRepository()).toBeInstanceOf(PostgresRawItemRepository);
  });

  it("Deve criar um item com status 'new' e id/timestamps", async () => {
    // Act
    const created = await getRawItemRepository().create(input);

    // Assert
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.status).toBe("new");
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve recuperar um item pelo id", async () => {
    // Arrange
    const created = await getRawItemRepository().create(input);

    // Act + Assert
    expect(await getRawItemRepository().findById(created.id)).toEqual(created);
  });

  it("Deve listar todos os itens armazenados", async () => {
    // Arrange
    await getRawItemRepository().create(input);
    await getRawItemRepository().create({
      ...input,
      sourceUrl: "https://e.com/2",
    });

    // Act + Assert
    expect(await getRawItemRepository().findAll()).toHaveLength(2);
  });

  it("Deve lançar erro quando o sourceUrl já existe (unicidade)", async () => {
    // Arrange
    await getRawItemRepository().create(input);

    // Act + Assert
    await expect(getRawItemRepository().create(input)).rejects.toThrow();
  });

  it("Deve mover new->queued no queue", async () => {
    // Arrange
    const created = await getRawItemRepository().create(input);

    // Act
    const queued = await getRawItemRepository().queue(created.id);

    // Assert
    expect(queued?.status).toBe("queued");
  });

  it("Deve mover queued->ideated no ideate", async () => {
    // Arrange
    const created = await getRawItemRepository().create(input);
    await getRawItemRepository().queue(created.id);

    // Act + Assert
    expect((await getRawItemRepository().ideate(created.id))?.status).toBe(
      "ideated",
    );
  });

  it("Deve descartar a partir de new e de queued", async () => {
    // Arrange / Act / Assert
    const a = await getRawItemRepository().create(input);
    expect((await getRawItemRepository().discard(a.id))?.status).toBe(
      "discarded",
    );

    const b = await getRawItemRepository().create({
      ...input,
      sourceUrl: "https://e.com/b",
    });
    await getRawItemRepository().queue(b.id);
    expect((await getRawItemRepository().discard(b.id))?.status).toBe(
      "discarded",
    );
  });

  it("Deve retornar undefined ao descartar a partir de um estado ilegal (ideated)", async () => {
    // Arrange
    const created = await getRawItemRepository().create({
      ...input,
      sourceUrl: "https://e.com/c",
    });
    await getRawItemRepository().queue(created.id);
    await getRawItemRepository().ideate(created.id);

    // Act + Assert
    expect(await getRawItemRepository().discard(created.id)).toBeUndefined();
    expect((await getRawItemRepository().findById(created.id))?.status).toBe(
      "ideated",
    );
  });

  it("Deve retornar undefined ao descartar um item já descartado", async () => {
    // Arrange
    const created = await getRawItemRepository().create({
      ...input,
      sourceUrl: "https://e.com/d",
    });
    await getRawItemRepository().discard(created.id);

    // Act + Assert
    expect(await getRawItemRepository().discard(created.id)).toBeUndefined();
  });

  it("Deve retornar undefined quando o item não está no estado esperado (CAS miss)", async () => {
    // Arrange
    const created = await getRawItemRepository().create(input);

    // Act + Assert: 'ideate' exige 'queued'; ainda está 'new'
    expect(await getRawItemRepository().ideate(created.id)).toBeUndefined();
    // segunda fila após já consumido também falha
    await getRawItemRepository().queue(created.id);
    expect(await getRawItemRepository().queue(created.id)).toBeUndefined();
  });

  it("Deve retornar undefined ao transicionar id inexistente", async () => {
    // Act + Assert
    expect(await getRawItemRepository().queue(MISSING_ID)).toBeUndefined();
  });
});

describe("Dado o PostgresRawItemRepository.ingest (dedup)", () => {
  beforeEach(truncateAllTables);

  it("Deve criar o item quando o sourceUrl é novo", async () => {
    // Act
    const created = await getRawItemRepository().ingest(input);

    // Assert
    expect(created?.status).toBe("new");
    expect(await getRawItemRepository().findAll()).toHaveLength(1);
  });

  it("Deve retornar undefined (no-op) quando o sourceUrl já existe", async () => {
    // Arrange
    await getRawItemRepository().ingest(input);

    // Act
    const result = await getRawItemRepository().ingest(input);

    // Assert
    expect(result).toBeUndefined();
    expect(await getRawItemRepository().findAll()).toHaveLength(1);
  });
});
