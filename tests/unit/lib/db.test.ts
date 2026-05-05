import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class MockPrismaClient {
  $connect = vi.fn();
  $disconnect = vi.fn();
}

vi.mock("@/generated/prisma/client", () => ({
  PrismaClient: MockPrismaClient,
}));

describe("db singleton", () => {
  beforeEach(() => {
    const global = globalThis as Record<string, unknown>;
    delete global.__prisma;
  });

  afterEach(() => {
    vi.resetModules();
  });

  it("exports prisma proxy", async () => {
    const { prisma: sut } = await import("@/lib/db");
    expect(sut).toBeDefined();
    // Trigger lazy init by accessing a property
    expect(typeof sut.$connect).toBe("function");
    expect(typeof sut.$disconnect).toBe("function");
  });

  it("initializes client eagerly on module load in non-prod", async () => {
    const global = globalThis as Record<string, unknown>;
    expect(global.__prisma).toBeUndefined();

    const { prisma } = await import("@/lib/db");
    expect(prisma).toBeDefined();

    // In development, client is cached globally
    if (process.env.NODE_ENV !== "production") {
      expect(global.__prisma).toBeDefined();
    }
  });

  it("reuses cached instance", async () => {
    const { prisma } = await import("@/lib/db");
    void prisma.$connect;
    const client1 = (globalThis as Record<string, unknown>).__prisma;

    void prisma.$disconnect;
    const client2 = (globalThis as Record<string, unknown>).__prisma;

    expect(client1).toBe(client2);
  });
});
