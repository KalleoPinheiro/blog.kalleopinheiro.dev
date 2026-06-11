import { describe, expect, it } from "vitest";
import { loadRoutinesConfig } from "../../../routines/lib/config";

describe("Dado o carregamento da configuração de routines", () => {
  it("Deve retornar baseUrl e apiKey quando ambas as env vars existem", () => {
    // Arrange
    const env = {
      ROUTINES_BASE_URL: "https://blog.dev",
      ROUTINES_API_KEY: "a-very-long-random-routines-key-0123456789",
    };

    // Act
    const config = loadRoutinesConfig(env);

    // Assert
    expect(config).toEqual({
      baseUrl: "https://blog.dev",
      apiKey: "a-very-long-random-routines-key-0123456789",
    });
  });

  it("Deve remover a barra final do baseUrl quando presente", () => {
    // Arrange
    const env = {
      ROUTINES_BASE_URL: "https://blog.dev/",
      ROUTINES_API_KEY: "key-key-key-key-key-key-key-key-key",
    };

    // Act
    const config = loadRoutinesConfig(env);

    // Assert
    expect(config.baseUrl).toBe("https://blog.dev");
  });

  it("Deve remover múltiplas barras finais do baseUrl", () => {
    // Arrange
    const env = {
      ROUTINES_BASE_URL: "https://blog.dev///",
      ROUTINES_API_KEY: "key-key-key-key-key-key-key-key-key",
    };

    // Act
    const config = loadRoutinesConfig(env);

    // Assert
    expect(config.baseUrl).toBe("https://blog.dev");
  });

  it("Deve lançar listando as variáveis ausentes quando faltam ambas", () => {
    // Arrange
    const env = {};

    // Act & Assert
    expect(() => loadRoutinesConfig(env)).toThrowError(
      /ROUTINES_BASE_URL, ROUTINES_API_KEY/,
    );
  });

  it("Deve lançar quando apenas a apiKey está em branco", () => {
    // Arrange
    const env = {
      ROUTINES_BASE_URL: "https://blog.dev",
      ROUTINES_API_KEY: "   ",
    };

    // Act & Assert
    expect(() => loadRoutinesConfig(env)).toThrowError(/ROUTINES_API_KEY/);
  });
});
