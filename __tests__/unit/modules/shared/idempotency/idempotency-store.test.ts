// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/modules/shared/database/client";
import { idempotencyKeys } from "@/modules/shared/database/schema/idempotency-keys";
import {
  getIdempotencyStore,
  PostgresIdempotencyStore,
} from "@/modules/shared/idempotency/idempotency.store";
import { truncateAllTables } from "../../../../setup/test-db";

const KEY = "22222222-2222-2222-2222-222222222222";
const FINGERPRINT = "fp";

describe("Dado o PostgresIdempotencyStore", () => {
  let store: PostgresIdempotencyStore;

  beforeEach(async () => {
    await truncateAllTables();
    store = new PostgresIdempotencyStore(getDb());
  });

  it("Deve retornar o adapter Postgres via getIdempotencyStore", () => {
    // Act + Assert
    expect(getIdempotencyStore()).toBeInstanceOf(PostgresIdempotencyStore);
  });

  it("Deve reservar a chave e retornar undefined quando ela está ausente", async () => {
    // Act
    const existing = await store.reserve(KEY, FINGERPRINT);

    // Assert: the row is persisted, pending (no response yet).
    expect(existing).toBeUndefined();
    const stored = await store.find(KEY);
    expect(stored).toEqual({
      key: KEY,
      fingerprint: FINGERPRINT,
      response: undefined,
    });
  });

  it("Deve retornar o registro existente em uma segunda reserva (claim perdido)", async () => {
    // Arrange
    await store.reserve(KEY, FINGERPRINT);

    // Act
    const existing = await store.reserve(KEY, "outro");

    // Assert: a reserva original vence; o fingerprint não é sobrescrito
    expect(existing).toMatchObject({ key: KEY, fingerprint: FINGERPRINT });
  });

  it("Deve gravar a resposta ao finalizar uma reserva", async () => {
    // Arrange
    await store.reserve(KEY, FINGERPRINT);

    // Act
    await store.finalize(KEY, { status: 201, body: { id: "1" } });

    // Assert
    expect(await store.find(KEY)).toEqual({
      key: KEY,
      fingerprint: FINGERPRINT,
      response: { status: 201, body: { id: "1" } },
    });
  });

  it("Deve remover uma reserva pendente ao liberar (release)", async () => {
    // Arrange
    await store.reserve(KEY, FINGERPRINT);

    // Act
    await store.release(KEY);

    // Assert
    expect(await store.find(KEY)).toBeUndefined();
  });

  it("Deve preservar uma reserva já finalizada ao liberar", async () => {
    // Arrange
    await store.reserve(KEY, FINGERPRINT);
    await store.finalize(KEY, { status: 201, body: { id: "1" } });

    // Act
    await store.release(KEY);

    // Assert
    expect(await store.find(KEY)).toMatchObject({
      response: { status: 201 },
    });
  });

  it("Deve podar chaves anteriores ao corte e preservar as mais recentes", async () => {
    // Arrange — duas chaves: uma antiga, uma recente (createdAt explícito).
    const cutoff = new Date("2026-06-10T00:00:00.000Z");
    await getDb()
      .insert(idempotencyKeys)
      .values([
        {
          key: "old",
          fingerprint: FINGERPRINT,
          createdAt: new Date("2026-06-01T00:00:00.000Z"),
        },
        {
          key: "recent",
          fingerprint: FINGERPRINT,
          createdAt: new Date("2026-06-20T00:00:00.000Z"),
        },
      ]);

    // Act
    await store.prune(cutoff);

    // Assert
    expect(await store.find("old")).toBeUndefined();
    expect(await store.find("recent")).toBeDefined();
  });

  it("Deve podar um registro criado por reserve (createdAt carimbado, não no-op)", async () => {
    // Arrange — reserve carimba created_at ~agora (default now()).
    await store.reserve(KEY, FINGERPRINT);

    // Act — corte no futuro: o registro recém-reservado é anterior a ele.
    await store.prune(new Date(Date.now() + 60_000));

    // Assert
    expect(await store.find(KEY)).toBeUndefined();
  });

  it("Deve podar uma reserva pendente antiga (claim órfão de processo morto)", async () => {
    // Arrange — reserva pendente (sem response) e antiga.
    await getDb()
      .insert(idempotencyKeys)
      .values({
        key: KEY,
        fingerprint: FINGERPRINT,
        createdAt: new Date("2026-06-01T00:00:00.000Z"),
      });

    // Act
    await store.prune(new Date("2026-06-10T00:00:00.000Z"));

    // Assert
    expect(await store.find(KEY)).toBeUndefined();
  });
});
