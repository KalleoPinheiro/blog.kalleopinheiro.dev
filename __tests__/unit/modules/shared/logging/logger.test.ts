import { describe, expect, it } from "vitest";
import { resolveLogLevel } from "@/modules/shared/logging/logger";

describe("Dado o resolveLogLevel", () => {
  it("Deve retornar o nível quando é um nível pino válido", () => {
    // Arrange / Act / Assert
    expect(resolveLogLevel("debug")).toBe("debug");
    expect(resolveLogLevel("silent")).toBe("silent");
  });

  it("Deve normalizar espaços e caixa antes de validar", () => {
    expect(resolveLogLevel("  WARN  ")).toBe("warn");
  });

  it("Deve cair para 'info' quando o valor não é um nível válido", () => {
    // Arrange: a typo would otherwise become an undefined pino custom level
    expect(resolveLogLevel("warnn")).toBe("info");
  });

  it("Deve cair para 'info' quando ausente ou vazio", () => {
    expect(resolveLogLevel(undefined)).toBe("info");
    expect(resolveLogLevel("   ")).toBe("info");
  });
});
