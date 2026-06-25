import { describe, expect, it, vi } from "vitest";
import type { IdempotencyStore } from "@/modules/shared/idempotency/idempotency.store";
import {
  IDEMPOTENCY_RETENTION_MS,
  pruneExpiredIdempotencyKeys,
} from "@/modules/shared/idempotency/prune-idempotency";
import { logger } from "@/modules/shared/logging/logger";

/** A store stub exposing only `prune` (the sole method this helper uses). */
function storeWith(prune: IdempotencyStore["prune"]): IdempotencyStore {
  return { prune } as unknown as IdempotencyStore;
}

describe("Dado o pruneExpiredIdempotencyKeys", () => {
  it("Deve podar pelo corte = now - janela de retenção e retornar true", async () => {
    // Arrange
    const now = new Date("2026-06-20T00:00:00.000Z");
    const prune = vi.fn().mockResolvedValue(undefined);

    // Act
    const ok = await pruneExpiredIdempotencyKeys(storeWith(prune), now);

    // Assert
    expect(ok).toBe(true);
    expect(prune).toHaveBeenCalledWith(
      new Date(now.getTime() - IDEMPOTENCY_RETENTION_MS),
    );
  });

  it("Deve engolir erros do store, logar warn e retornar false (best-effort)", async () => {
    // Arrange
    const prune = vi.fn().mockRejectedValue(new Error("db down"));
    const warn = vi.spyOn(logger, "warn").mockImplementation(() => undefined);

    // Act
    const ok = await pruneExpiredIdempotencyKeys(storeWith(prune), new Date());

    // Assert: chronic failures stay observable instead of silent.
    expect(ok).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
