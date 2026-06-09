import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryIdempotencyStore } from "@/modules/shared/idempotency/idempotency.store";
import type { IdempotencyRecord } from "@/modules/shared/idempotency/idempotency.types";
import { withIdempotency } from "@/modules/shared/idempotency/with-idempotency";

const KEY = "11111111-1111-1111-1111-111111111111";
const FINGERPRINT = "abc123";

describe("Dado o withIdempotency", () => {
  let store: InMemoryIdempotencyStore;
  let records: Map<string, IdempotencyRecord>;

  beforeEach(() => {
    records = new Map();
    store = new InMemoryIdempotencyStore(records);
  });

  it("Deve executar o handler e armazenar a resposta na primeira chamada", async () => {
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
      fingerprint: FINGERPRINT,
      status: 201,
    });
  });

  it("Deve repetir a resposta sem reexecutar o handler quando o fingerprint confere", async () => {
    // Arrange
    records.set(KEY, {
      key: KEY,
      fingerprint: FINGERPRINT,
      status: 201,
      body: { id: "1" },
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

  it("Deve retornar conflito sem efeito quando o fingerprint difere", async () => {
    // Arrange
    records.set(KEY, {
      key: KEY,
      fingerprint: "outro-fingerprint",
      status: 201,
      body: { id: "1" },
    });
    const handler = vi.fn();

    // Act
    const outcome = await withIdempotency(KEY, FINGERPRINT, handler, store);

    // Assert
    expect(handler).not.toHaveBeenCalled();
    expect(outcome).toEqual({ kind: "conflict" });
  });

  it("Deve propagar o erro e não armazenar nada quando o handler falha", async () => {
    // Arrange
    const handler = vi.fn().mockRejectedValue(new Error("boom"));

    // Act + Assert
    await expect(
      withIdempotency(KEY, FINGERPRINT, handler, store),
    ).rejects.toThrow("boom");
    expect(records.has(KEY)).toBe(false);
  });
});
