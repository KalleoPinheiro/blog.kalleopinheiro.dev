import { describe, expect, it } from "vitest";
import {
  assertRequiredEnv,
  findMissingEnv,
  REQUIRED_ENV_VARS,
} from "@/modules/shared/config/env";

const complete: NodeJS.ProcessEnv = {
  AUTH_SECRET: "secret",
  DATABASE_URL: "postgres://x",
  ROUTINES_API_KEY: "key",
};

describe("Dado o findMissingEnv", () => {
  it("Deve retornar vazio quando todas as obrigatórias estão presentes", () => {
    // Act
    const missing = findMissingEnv(complete);

    // Assert
    expect(missing).toEqual([]);
  });

  it("Deve listar as variáveis ausentes", () => {
    // Arrange
    const env: NodeJS.ProcessEnv = { AUTH_SECRET: "secret" };

    // Act
    const missing = findMissingEnv(env);

    // Assert
    expect(missing).toEqual(["DATABASE_URL", "ROUTINES_API_KEY"]);
  });

  it("Deve tratar valores em branco como ausentes", () => {
    // Arrange
    const env: NodeJS.ProcessEnv = { ...complete, AUTH_SECRET: "   " };

    // Act
    const missing = findMissingEnv(env);

    // Assert
    expect(missing).toEqual(["AUTH_SECRET"]);
  });

  it("Deve cobrir exatamente AUTH_SECRET, DATABASE_URL e ROUTINES_API_KEY", () => {
    // Assert
    expect([...REQUIRED_ENV_VARS]).toEqual([
      "AUTH_SECRET",
      "DATABASE_URL",
      "ROUTINES_API_KEY",
    ]);
  });
});

describe("Dado o assertRequiredEnv", () => {
  it("Deve não lançar quando o ambiente está completo", () => {
    // Act + Assert
    expect(() => assertRequiredEnv(complete)).not.toThrow();
  });

  it("Deve lançar listando todas as variáveis ausentes", () => {
    // Arrange
    const env: NodeJS.ProcessEnv = { DATABASE_URL: "postgres://x" };

    // Act + Assert
    expect(() => assertRequiredEnv(env)).toThrowError(
      /AUTH_SECRET.*ROUTINES_API_KEY/,
    );
  });
});
