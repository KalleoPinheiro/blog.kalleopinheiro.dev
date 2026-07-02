import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import type { CreateRawItemInput } from "@/modules/curation/domain/curation.types";

const input: CreateRawItemInput = {
  sourceType: "rss",
  sourceUrl: "https://example.com/a",
  title: "Título",
  summary: null,
  publishedAt: null,
  tags: ["react"],
};

describe("Dado o InMemoryRawItemRepository", () => {
  let repository: InMemoryRawItemRepository;

  beforeEach(() => {
    repository = new InMemoryRawItemRepository(new Map());
  });

  it("Deve criar um item com status 'new' e id/timestamps", async () => {
    // Act
    const created = await repository.create(input);

    // Assert
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.status).toBe("new");
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve recuperar um item pelo id", async () => {
    // Arrange
    const created = await repository.create(input);

    // Act + Assert
    expect(await repository.findById(created.id)).toEqual(created);
  });

  it("Deve listar todos os itens armazenados", async () => {
    // Arrange
    await repository.create(input);
    await repository.create({ ...input, sourceUrl: "https://e.com/2" });

    // Act + Assert
    expect(await repository.findAll()).toHaveLength(2);
  });

  it("Deve lançar erro quando o sourceUrl já existe (unicidade)", async () => {
    // Arrange
    await repository.create(input);

    // Act + Assert
    await expect(repository.create(input)).rejects.toThrow(
      /Duplicate sourceUrl/,
    );
  });

  it("Deve mover new->queued no queue", async () => {
    const created = await repository.create(input);
    const queued = await repository.queue(created.id);
    expect(queued?.status).toBe("queued");
  });

  it("Deve mover queued->ideated no ideate", async () => {
    const created = await repository.create(input);
    await repository.queue(created.id);
    expect((await repository.ideate(created.id))?.status).toBe("ideated");
  });

  it("Deve descartar a partir de new e de queued", async () => {
    const a = await repository.create(input);
    expect((await repository.discard(a.id))?.status).toBe("discarded");

    const b = await repository.create({
      ...input,
      sourceUrl: "https://e.com/b",
    });
    await repository.queue(b.id);
    expect((await repository.discard(b.id))?.status).toBe("discarded");
  });

  it("Deve retornar undefined ao descartar a partir de um estado ilegal (ideated)", async () => {
    const created = await repository.create({
      ...input,
      sourceUrl: "https://e.com/c",
    });
    await repository.queue(created.id);
    await repository.ideate(created.id);

    expect(await repository.discard(created.id)).toBeUndefined();
    expect((await repository.findById(created.id))?.status).toBe("ideated");
  });

  it("Deve retornar undefined ao descartar um item já descartado", async () => {
    const created = await repository.create({
      ...input,
      sourceUrl: "https://e.com/d",
    });
    await repository.discard(created.id);

    expect(await repository.discard(created.id)).toBeUndefined();
  });

  it("Deve retornar undefined quando o item não está no estado esperado (CAS miss)", async () => {
    const created = await repository.create(input);
    // 'ideate' exige 'queued'; ainda está 'new'
    expect(await repository.ideate(created.id)).toBeUndefined();
    // segunda fila após já consumido também falha
    await repository.queue(created.id);
    expect(await repository.queue(created.id)).toBeUndefined();
  });

  it("Deve retornar undefined ao transicionar id inexistente", async () => {
    expect(await repository.queue("missing")).toBeUndefined();
  });
});

describe("Dado o InMemoryRawItemRepository.ingest (dedup)", () => {
  let repository: InMemoryRawItemRepository;

  beforeEach(() => {
    repository = new InMemoryRawItemRepository(new Map());
  });

  it("Deve criar o item quando o sourceUrl é novo", async () => {
    // Act
    const created = await repository.ingest(input);

    // Assert
    expect(created?.status).toBe("new");
    expect(await repository.findAll()).toHaveLength(1);
  });

  it("Deve retornar undefined (no-op) quando o sourceUrl já existe", async () => {
    // Arrange
    await repository.ingest(input);

    // Act
    const result = await repository.ingest(input);

    // Assert
    expect(result).toBeUndefined();
    expect(await repository.findAll()).toHaveLength(1);
  });
});
