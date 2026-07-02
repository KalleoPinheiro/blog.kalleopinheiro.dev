import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/database/health", () => ({
  checkDatabase: vi.fn(),
}));

import { GET } from "@/app/api/healthcheck/route";
import { checkDatabase } from "@/modules/shared/database/health";

const checkDatabaseMock = vi.mocked(checkDatabase);
const KEY = "a-very-long-random-routines-key-0123456789";

function request(auth?: string): Request {
  const headers: Record<string, string> = {};
  if (auth !== undefined) {
    headers.authorization = auth;
  }
  return new Request("https://blog.dev/api/healthcheck", { headers });
}

beforeEach(() => {
  checkDatabaseMock.mockReset();
  vi.stubEnv("ROUTINES_API_KEY", KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o endpoint GET /api/healthcheck sem Bearer (S6)", () => {
  it("Deve responder 200 só com status, sem uptime/database, quando o banco está acessível", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "ok", mode: "in-memory" });

    // Act
    const response = await GET(request());
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });

  it("Deve responder 503 só com status degraded quando o banco está inacessível", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "error", mode: "postgres" });

    // Act
    const response = await GET(request());
    const body = await response.json();

    // Assert
    expect(response.status).toBe(503);
    expect(body).toEqual({ status: "degraded" });
  });

  it("Deve responder 200 só com status quando o Bearer é inválido", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "ok", mode: "in-memory" });

    // Act
    const response = await GET(request("Bearer wrong"));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });
});

describe("Dado o endpoint GET /api/healthcheck com Bearer válido", () => {
  it("Deve responder com o payload completo (uptime, timestamp, database)", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "ok", mode: "in-memory" });

    // Act
    const response = await GET(request(`Bearer ${KEY}`));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.database).toEqual({ status: "ok", mode: "in-memory" });
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(typeof body.timestamp).toBe("string");
  });

  it("Deve responder 503 e status degraded com detalhes quando o banco está inacessível", async () => {
    // Arrange
    checkDatabaseMock.mockResolvedValue({ status: "error", mode: "postgres" });

    // Act
    const response = await GET(request(`Bearer ${KEY}`));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(503);
    expect(body.status).toBe("degraded");
    expect(body.database).toEqual({ status: "error", mode: "postgres" });
  });
});
