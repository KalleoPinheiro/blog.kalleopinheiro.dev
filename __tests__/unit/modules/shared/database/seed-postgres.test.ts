import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/modules/shared/database/client";
import { posts as postsTable } from "@/modules/shared/database/schema/posts";
import { users as usersTable } from "@/modules/shared/database/schema/users";
import { seedPostgres } from "@/modules/shared/database/seed";

describe("Dado o seedPostgres", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_ADMIN_EMAIL", "admin@example.com");
    vi.stubEnv("AUTH_ADMIN_PASSWORD", "s3cret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve inserir posts antes de usuários, em suas tabelas, de forma idempotente", async () => {
    // Arrange
    const onConflictDoNothing = vi.fn(() => Promise.resolve());
    const values = vi.fn(() => ({ onConflictDoNothing }));
    const insert = vi.fn(() => ({ values }));
    const db = { insert } as unknown as Database;

    // Act
    await seedPostgres(db);

    // Assert: idempotent upsert on both inserts
    expect(insert).toHaveBeenCalledTimes(2);
    expect(onConflictDoNothing).toHaveBeenCalledTimes(2);
    // First insert targets posts, second targets users (order matters).
    expect(insert.mock.calls[0][0]).toBe(postsTable);
    expect(insert.mock.calls[1][0]).toBe(usersTable);
    expect(insert.mock.invocationCallOrder[0]).toBeLessThan(
      insert.mock.invocationCallOrder[1],
    );
    // The posts batch carries the seeded posts (curated + extras).
    const firstBatch = values.mock.calls[0][0] as unknown[];
    expect(firstBatch.length).toBeGreaterThan(0);
  });

  it("Deve falhar rápido quando as credenciais de admin estão ausentes", async () => {
    // Arrange
    vi.stubEnv("AUTH_ADMIN_EMAIL", "");
    vi.stubEnv("AUTH_ADMIN_PASSWORD", "");
    const db = { insert: vi.fn() } as unknown as Database;

    // Act + Assert
    await expect(seedPostgres(db)).rejects.toThrow(
      /AUTH_ADMIN_EMAIL and AUTH_ADMIN_PASSWORD/,
    );
  });
});
