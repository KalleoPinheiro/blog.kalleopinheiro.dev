import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/database/health", () => ({
  checkDatabase: vi.fn(),
}));

import { GET } from "@/app/api/healthcheck/route";
import { checkDatabase } from "@/modules/shared/database/health";

const checkDatabaseMock = vi.mocked(checkDatabase);

beforeEach(() => {
  checkDatabaseMock.mockReset();
});

describe("Dado o endpoint GET /api/healthcheck", () => {
  it("Deve responder 200 e status ok quando o banco está acessível", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "ok", mode: "in-memory" });

    // Act
    const response = await GET();
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.database).toEqual({ status: "ok", mode: "in-memory" });
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(typeof body.timestamp).toBe("string");
  });

  it("Deve responder 503 e status degraded quando o banco está inacessível", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "error", mode: "postgres" });

    // Act
    const response = await GET();
    const body = await response.json();

    // Assert
    expect(response.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.database).toEqual({ status: "error", mode: "postgres" });
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(typeof body.timestamp).toBe("string");
  });
});
