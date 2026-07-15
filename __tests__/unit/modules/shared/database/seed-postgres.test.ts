import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/modules/shared/database/client";
import { posts as postsTable } from "@/modules/shared/database/schema/posts";
import { users as usersTable } from "@/modules/shared/database/schema/users";
import { seedPostgres } from "@/modules/shared/database/seed-postgres";

describe("Dado o seedPostgres", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_ADMIN_EMAIL", "admin@example.com");
    vi.stubEnv("AUTH_ADMIN_PASSWORD", "s3cret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve inserir somente o usuário admin, de forma idempotente", async () => {
    // Arrange
    const onConflictDoNothing = vi.fn(() => Promise.resolve());
    const values = vi.fn(() => ({ onConflictDoNothing }));
    const insert = vi.fn(() => ({ values }));
    const db = { insert } as unknown as Database;

    // Act
    await seedPostgres(db);

    // Assert: single idempotent upsert targeting users only (no sample posts)
    expect(insert).toHaveBeenCalledTimes(1);
    expect(onConflictDoNothing).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toBe(usersTable);
    expect(insert).not.toHaveBeenCalledWith(postsTable);
    const batch = values.mock.calls[0][0] as Array<
      Pick<typeof usersTable.$inferInsert, "email" | "role">
    >;
    expect(batch).toHaveLength(1);
    expect(batch[0].email).toBe("admin@example.com");
    expect(batch[0].role).toBe("admin");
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
