import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireBearerToken } from "@/modules/auth/services/routine-auth";

const KEY = "a-very-long-random-routines-key-0123456789";

function requestWith(authorization?: string): Request {
  return new Request("https://blog.dev/api/routines/raw-items", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

describe("Dado o requireBearerToken", () => {
  beforeEach(() => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve aceitar quando o Bearer token confere", () => {
    // Arrange
    const request = requestWith(`Bearer ${KEY}`);

    // Act
    const result = requireBearerToken(request);

    // Assert
    expect(result).toBe(true);
  });

  it("Deve rejeitar quando o token está errado", () => {
    // Arrange
    const request = requestWith("Bearer wrong-token");

    // Act
    const result = requireBearerToken(request);

    // Assert
    expect(result).toBe(false);
  });

  it("Deve rejeitar quando falta o header Authorization", () => {
    // Arrange
    const request = requestWith();

    // Act
    const result = requireBearerToken(request);

    // Assert
    expect(result).toBe(false);
  });

  it("Deve rejeitar quando o esquema não é Bearer", () => {
    // Arrange
    const request = requestWith(`Basic ${KEY}`);

    // Act
    const result = requireBearerToken(request);

    // Assert
    expect(result).toBe(false);
  });

  it("Deve rejeitar quando ROUTINES_API_KEY não está configurada", () => {
    // Arrange
    vi.stubEnv("ROUTINES_API_KEY", "");
    const request = requestWith(`Bearer ${KEY}`);

    // Act
    const result = requireBearerToken(request);

    // Assert
    expect(result).toBe(false);
  });

  it("Deve rejeitar quando ROUTINES_API_KEY contém apenas espaços", () => {
    // Arrange
    vi.stubEnv("ROUTINES_API_KEY", "   ");
    const request = requestWith("Bearer    ");

    // Act
    const result = requireBearerToken(request);

    // Assert
    expect(result).toBe(false);
  });
});
