import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/modules/shared/database/client";
import { seedPostgres } from "@/modules/shared/database/seed";

describe("Dado o seedPostgres", () => {
  it("Deve inserir posts e usuários de forma idempotente (onConflictDoNothing)", async () => {
    // Arrange
    const onConflictDoNothing = vi.fn(() => Promise.resolve());
    const values = vi.fn(() => ({ onConflictDoNothing }));
    const insert = vi.fn(() => ({ values }));
    const db = { insert } as unknown as Database;

    // Act
    await seedPostgres(db);

    // Assert
    expect(insert).toHaveBeenCalledTimes(2);
    expect(onConflictDoNothing).toHaveBeenCalledTimes(2);
    // First insert carries the seeded posts (curated + extras).
    const firstBatch = values.mock.calls[0][0] as unknown[];
    expect(firstBatch.length).toBeGreaterThan(0);
  });
});
