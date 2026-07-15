// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/modules/shared/database/client";
import {
  type IdempotencyStore,
  PostgresIdempotencyStore,
} from "@/modules/shared/idempotency/idempotency.store";
import { withIdempotency } from "@/modules/shared/idempotency/with-idempotency";
import { truncateAllTables } from "../../../../setup/test-db";

const KEY = "11111111-1111-1111-1111-111111111111";
const FINGERPRINT = "abc123";

/** Mock store with a won claim by default; override per test. */
function mockStore(
  overrides: Partial<IdempotencyStore> = {},
): IdempotencyStore {
  return {
    reserve: vi.fn().mockResolvedValue(undefined),
    finalize: vi.fn().mockResolvedValue(undefined),
    release: vi.fn().mockResolvedValue(undefined),
    find: vi.fn().mockResolvedValue(undefined),
    prune: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

const noSleep = async (): Promise<void> => {};

describe("Dado o withIdempotency", () => {
  let store: PostgresIdempotencyStore;

  beforeEach(async () => {
    await truncateAllTables();
    store = new PostgresIdempotencyStore(getDb());
  });

  it("Deve executar o handler e finalizar a resposta na primeira chamada", async () => {
    // Arrange
    const handler = vi
      .fn()
      .mockResolvedValue({ status: 201, body: { id: "1" } });

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store);

    // Assert
    expect(handler).toHaveBeenCalledOnce();
    expect(outcome).toEqual({
      kind: "executed",
      status: 201,
      body: { id: "1" },
    });
    expect(await store.find(KEY)).toMatchObject({
      key: KEY,
      fingerprint: FINGERPRINT,
      response: { status: 201, body: { id: "1" } },
    });
  });

  it("Deve repetir a resposta sem reexecutar o handler quando o fingerprint confere", async () => {
    // Arrange: reserva já finalizada
    await store.reserve(KEY, FINGERPRINT);
    await store.finalize(KEY, { status: 201, body: { id: "1" } });
    const handler = vi.fn();

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store);

    // Assert
    expect(handler).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      kind: "replayed",
      status: 201,
      body: { id: "1" },
    });
  });

  it("Deve retornar in_progress quando o mesmo request ainda está em execução", async () => {
    // Arrange: reserva pendente (sem response), mesmo fingerprint
    await store.reserve(KEY, FINGERPRINT);
    const handler = vi.fn();

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store);

    // Assert
    expect(handler).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "in_progress" });
  });

  it("Deve retornar conflito sem efeito quando o fingerprint difere", async () => {
    // Arrange
    await store.reserve(KEY, "outro-fingerprint");
    const handler = vi.fn();

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store);

    // Assert
    expect(handler).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "conflict" });
  });

  it("Deve liberar a reserva e propagar o erro quando o handler falha", async () => {
    // Arrange
    const handler = vi.fn().mockRejectedValue(new Error("boom"));

    // Act + Assert
    await expect(
      withIdempotency(KEY, FINGERPRINT, handler, store),
    ).rejects.toThrow("boom");
    expect(await store.find(KEY)).toBeUndefined();
  });

  it("Deve repetir o finalize sem liberar a reserva quando há falha transitória", async () => {
    // Arrange: finalize falha uma vez e depois sucede
    const finalize = vi
      .fn()
      .mockRejectedValueOnce(new Error("db blip"))
      .mockResolvedValueOnce(undefined);
    const release = vi.fn();
    const flakyStore = mockStore({ finalize, release });
    const handler = vi
      .fn()
      .mockResolvedValue({ status: 201, body: { id: "1" } });

    // Act
    const outcome = await withIdempotency(
      KEY,
      FINGERPRINT,
      handler,
      flakyStore,
      {
        sleep: noSleep,
      },
    );

    // Assert: handler roda uma vez, finalize repete, reserva NÃO é liberada
    expect(handler).toHaveBeenCalledOnce();
    expect(finalize).toHaveBeenCalledTimes(2);
    expect(release).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      kind: "executed",
      status: 201,
      body: { id: "1" },
    });
  });

  it("Deve propagar o erro sem liberar quando o finalize esgota as tentativas", async () => {
    // Arrange: finalize sempre falha
    const finalize = vi.fn().mockRejectedValue(new Error("db down"));
    const release = vi.fn();
    const failingStore = mockStore({ finalize, release });
    const handler = vi.fn().mockResolvedValue({ status: 201, body: {} });

    // Act + Assert
    await expect(
      withIdempotency(KEY, FINGERPRINT, handler, failingStore, {
        attempts: 2,
        sleep: noSleep,
      }),
    ).rejects.toThrow("db down");
    expect(finalize).toHaveBeenCalledTimes(2);
    expect(release).not.toHaveBeenCalled();
  });

  it("Deve executar o handler exatamente uma vez sob chamadas concorrentes", async () => {
    // Arrange: duas chamadas concorrentes com a mesma chave. O handler segura
    // por alguns ms antes de resolver — contra Postgres real (I/O assíncrono,
    // sem o interleaving síncrono do Map em memória) isso garante que a
    // segunda `reserve()` sempre encontre a primeira ainda pendente
    // (in_progress) em vez de correr contra o `finalize` da vencedora.
    const handler = vi.fn().mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { status: 201, body: { id: "1" } };
    });

    // Act
    const [first, second] = await Promise.all([
      withIdempotency(KEY, FINGERPRINT, handler, store),
      withIdempotency(KEY, FINGERPRINT, handler, store),
    ]);

    // Assert: o handler roda no máximo uma vez; o perdedor não executa efeito
    expect(handler).toHaveBeenCalledOnce();
    const kinds = [first.kind, second.kind].sort();
    expect(kinds).toEqual(["executed", "in_progress"]);
  });
});
