import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryIdempotencyStore } from "@/modules/shared/idempotency/idempotency.store";
import type { IdempotencyRecord } from "@/modules/shared/idempotency/idempotency.types";

const KEY = "22222222-2222-2222-2222-222222222222";

function record(overrides: Partial<IdempotencyRecord> = {}): IdempotencyRecord {
  return {
    key: KEY,
    fingerprint: "fp",
    status: 201,
    body: { id: "1" },
    ...overrides,
  };
}

describe("Dado o InMemoryIdempotencyStore", () => {
  let records: Map<string, IdempotencyRecord>;
  let store: InMemoryIdempotencyStore;

  beforeEach(() => {
    records = new Map();
    store = new InMemoryIdempotencyStore(records);
  });

  it("Deve retornar undefined para uma chave desconhecida", async () => {
    // Act
    const found = await store.find(KEY);

    // Assert
    expect(found).toBeUndefined();
  });

  it("Deve persistir e recuperar um registro", async () => {
    // Arrange
    const entry = record();

    // Act
    await store.save(entry);
    const found = await store.find(KEY);

    // Assert
    expect(found).toEqual(entry);
  });

  it("Deve preservar o primeiro registro (insert-once) em chamadas repetidas", async () => {
    // Arrange
    await store.save(record({ status: 201 }));

    // Act
    await store.save(record({ status: 500, body: { error: "late" } }));
    const found = await store.find(KEY);

    // Assert
    expect(found?.status).toBe(201);
  });
});
