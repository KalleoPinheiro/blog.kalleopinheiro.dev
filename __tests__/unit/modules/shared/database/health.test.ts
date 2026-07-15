import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(),
}));

import { getDb } from "@/modules/shared/database/client";
import { checkDatabase } from "@/modules/shared/database/health";

const getDbMock = vi.mocked(getDb);

beforeEach(() => {
  getDbMock.mockReset();
});

describe("Dado o checkDatabase", () => {
  it("Deve reportar ok quando o ping no Postgres responde", async () => {
    // Arrange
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
    const execute = vi.fn().mockRejectedValue(new Error("connection refused"));
    getDbMock.mockReturnValue({ execute } as never);

    // Act + Assert
    await expect(checkDatabase()).resolves.toEqual({
      status: "error",
      mode: "postgres",
    });
  });

  it("Deve reportar error (sem lançar) quando getDb() lança (ex.: DATABASE_URL ausente)", async () => {
    // Arrange
    getDbMock.mockImplementation(() => {
      throw new Error("DATABASE_URL is required to connect to Postgres");
    });

    // Act + Assert
    await expect(checkDatabase()).resolves.toEqual({
      status: "error",
      mode: "postgres",
    });
  });
});
