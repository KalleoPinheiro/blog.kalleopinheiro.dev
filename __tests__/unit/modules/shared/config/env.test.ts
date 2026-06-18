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
    // Arrange
    const env = complete;

    // Act
    const missing = findMissingEnv(env);

    // Assert
    expect(missing).toEqual([]);
  });

  it("Deve listar as ausentes quando parte das obrigatórias não está definida", () => {
    // Arrange
    const env: NodeJS.ProcessEnv = { AUTH_SECRET: "secret" };

    // Act
    const missing = findMissingEnv(env);

    // Assert
    expect(missing).toEqual(["DATABASE_URL", "ROUTINES_API_KEY"]);
  });

  it("Deve tratar como ausente quando uma obrigatória só tem espaços", () => {
    // Arrange
    const env: NodeJS.ProcessEnv = { ...complete, AUTH_SECRET: "   " };

    // Act
    const missing = findMissingEnv(env);

    // Assert
    expect(missing).toEqual(["AUTH_SECRET"]);
  });

  it("Deve declarar exatamente AUTH_SECRET, DATABASE_URL e ROUTINES_API_KEY quando lista as obrigatórias", () => {
    // Arrange
    const required = [...REQUIRED_ENV_VARS];

    // Act + Assert
    expect(required).toEqual([
      "AUTH_SECRET",
      "DATABASE_URL",
      "ROUTINES_API_KEY",
    ]);
  });
});

describe("Dado o assertRequiredEnv", () => {
  it("Deve não lançar quando o ambiente está completo", () => {
    // Arrange
    const env = complete;

    // Act + Assert
    expect(() => assertRequiredEnv(env)).not.toThrow();
  });

  it("Deve lançar listando as ausentes quando há mais de uma faltando", () => {
    // Arrange
    const env: NodeJS.ProcessEnv = { DATABASE_URL: "postgres://x" };

    // Act + Assert
    expect(() => assertRequiredEnv(env)).toThrowError(
      /AUTH_SECRET.*ROUTINES_API_KEY/,
    );
  });
});
