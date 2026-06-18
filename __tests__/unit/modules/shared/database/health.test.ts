import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/database/db-mode", () => ({
  resolveDbMode: vi.fn(),
}));

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(),
}));

import { getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { checkDatabase } from "@/modules/shared/database/health";

const resolveDbModeMock = vi.mocked(resolveDbMode);
const getDbMock = vi.mocked(getDb);

beforeEach(() => {
  resolveDbModeMock.mockReset();
  getDbMock.mockReset();
});

describe("Dado o checkDatabase", () => {
  it("Deve reportar ok sem tocar no banco quando o modo é in-memory", async () => {
    // Arrange
    resolveDbModeMock.mockReturnValue("in-memory");

    // Act
    const health = await checkDatabase();

    // Assert
    expect(health).toEqual({ status: "ok", mode: "in-memory" });
    expect(getDbMock).not.toHaveBeenCalled();
  });

  it("Deve reportar ok quando o ping no Postgres responde", async () => {
    // Arrange
    resolveDbModeMock.mockReturnValue("postgres");
    const execute = vi.fn().mockResolvedValue([{ "?column?": 1 }]);
    getDbMock.mockReturnValue({ execute } as never);

    // Act
    const health = await checkDatabase();

    // Assert
    expect(health).toEqual({ status: "ok", mode: "postgres" });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("Deve reportar error (sem lançar) quando o ping no Postgres falha", async () => {
    // Arrange
    resolveDbModeMock.mockReturnValue("postgres");
    const execute = vi.fn().mockRejectedValue(new Error("connection refused"));
    getDbMock.mockReturnValue({ execute } as never);

    // Act + Assert
    await expect(checkDatabase()).resolves.toEqual({
      status: "error",
      mode: "postgres",
    });
  });

  it("Deve reportar error quando a resolução do modo falha (misconfig)", async () => {
    // Arrange
    resolveDbModeMock.mockImplementation(() => {
      throw new Error("DATABASE_URL is required outside test mode");
    });

    // Act + Assert
    await expect(checkDatabase()).resolves.toEqual({
      status: "error",
      mode: "postgres",
    });
  });
});
