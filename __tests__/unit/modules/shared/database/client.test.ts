import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// External driver/ORM are mocked: these are unit tests, so no real Postgres
// connection is opened (CLAUDE.md — isolate units, mock external dependencies).
vi.mock("postgres", () => ({ default: vi.fn(() => ({})) }));
vi.mock("drizzle-orm/postgres-js", () => ({
  drizzle: vi.fn(() => ({ marker: "drizzle-instance" })),
}));

describe("Dado o cliente de banco (getDb)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve lançar erro claro quando DATABASE_URL está ausente (sem fallback silencioso)", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "");
    const { getDb } = await import("@/modules/shared/database/client");

    // Act + Assert
    expect(() => getDb()).toThrowError(/DATABASE_URL is required/);
  });

  it("Deve reutilizar a mesma instância (singleton) quando DATABASE_URL está definida", async () => {
    // Arrange
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/blog");
    const { getDb } = await import("@/modules/shared/database/client");

    // Act
    const first = getDb();
    const second = getDb();

    // Assert
    expect(second).toBe(first);
  });
});
