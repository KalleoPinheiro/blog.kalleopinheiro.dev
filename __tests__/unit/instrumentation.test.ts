import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o register (instrumentation)", () => {
  it("Deve lançar em produção quando uma variável obrigatória falta", () => {
    // Arrange
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("DATABASE_URL", "postgres://x");
    vi.stubEnv("ROUTINES_API_KEY", "key");

    // Act + Assert
    expect(() => register()).toThrowError(/AUTH_SECRET/);
  });

  it("Deve não lançar em produção quando o ambiente está completo", () => {
    // Arrange
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "secret");
    vi.stubEnv("DATABASE_URL", "postgres://x");
    vi.stubEnv("ROUTINES_API_KEY", "key");

    // Act + Assert
    expect(() => register()).not.toThrow();
  });

  it("Deve ser no-op quando não está em produção, ainda que faltem variáveis", () => {
    // Arrange
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("ROUTINES_API_KEY", "");

    // Act + Assert
    expect(() => register()).not.toThrow();
  });
});
