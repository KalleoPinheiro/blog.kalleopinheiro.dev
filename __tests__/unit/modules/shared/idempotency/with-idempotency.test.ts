import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type IdempotencyStore,
  InMemoryIdempotencyStore,
} from "@/modules/shared/idempotency/idempotency.store";
import type { IdempotencyRecord } from "@/modules/shared/idempotency/idempotency.types";
import { withIdempotency } from "@/modules/shared/idempotency/with-idempotency";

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
  let store: InMemoryIdempotencyStore;
  let records: Map<string, IdempotencyRecord>;

  beforeEach(() => {
    records = new Map();
    store = new InMemoryIdempotencyStore(records);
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
    expect(records.get(KEY)).toMatchObject({
      key: KEY,
      fingerprint: FINGERPRINT,
      response: { status: 201, body: { id: "1" } },
    });
  });

  it("Deve repetir a resposta sem reexecutar o handler quando o fingerprint confere", async () => {
    // Arrange: reserva já finalizada
    records.set(KEY, {
      key: KEY,
      fingerprint: FINGERPRINT,
      response: { status: 201, body: { id: "1" } },
    });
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
    records.set(KEY, { key: KEY, fingerprint: FINGERPRINT });
    const handler = vi.fn();

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store);

    // Assert
    expect(handler).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "in_progress" });
  });

  it("Deve retornar conflito sem efeito quando o fingerprint difere", async () => {
    // Arrange
    records.set(KEY, { key: KEY, fingerprint: "outro-fingerprint" });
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
    expect(records.has(KEY)).toBe(false);
  });

  it("Deve repetir o finalize sem liberar a reserva quando há falha transitória", async () => {
    // Arrange: finalize falha uma vez e depois sucede
    const finalize = vi
      .fn()
      .mockRejectedValueOnce(new Error("db blip"))
      .mockResolvedValueOnce(undefined);
    const release = vi.fn();
    const store = mockStore({ finalize, release });
    const handler = vi
      .fn()
      .mockResolvedValue({ status: 201, body: { id: "1" } });

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store, {
      sleep: noSleep,
    });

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
    const store = mockStore({ finalize, release });
    const handler = vi.fn().mockResolvedValue({ status: 201, body: {} });

    // Act + Assert
    await expect(
      withIdempotency(KEY, FINGERPRINT, handler, store, {
        attempts: 2,
        sleep: noSleep,
      }),
    ).rejects.toThrow("db down");
    expect(finalize).toHaveBeenCalledTimes(2);
    expect(release).not.toHaveBeenCalled();
  });

  it("Deve executar o handler exatamente uma vez sob chamadas concorrentes", async () => {
    // Arrange: duas chamadas concorrentes com a mesma chave
    const handler = vi
      .fn()
      .mockResolvedValue({ status: 201, body: { id: "1" } });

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
