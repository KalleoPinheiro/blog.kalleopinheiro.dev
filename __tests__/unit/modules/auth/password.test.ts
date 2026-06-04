import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/modules/auth/services/password";

describe("Dado o hashPassword/verifyPassword", () => {
  it("Deve verificar com sucesso a senha correta", () => {
    // Arrange
    const hash = hashPassword("segredo123");

    // Act & Assert
    expect(verifyPassword("segredo123", hash)).toBe(true);
  });

  it("Deve falhar para a senha incorreta", () => {
    // Arrange
    const hash = hashPassword("segredo123");

    // Act & Assert
    expect(verifyPassword("errada", hash)).toBe(false);
  });

  it("Deve retornar false para um hash malformado", () => {
    // Act & Assert
    expect(verifyPassword("x", "sem-separador")).toBe(false);
  });

  it("Deve gerar hashes diferentes (salt aleatório) para a mesma senha", () => {
    // Act & Assert
    expect(hashPassword("a")).not.toBe(hashPassword("a"));
  });
});
