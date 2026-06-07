import { describe, expect, it } from "vitest";
import { resolveDbMode } from "@/modules/shared/database/db-mode";

describe("Dado o resolvedor de modo do banco (resolveDbMode)", () => {
  it("Deve escolher Postgres quando DATABASE_URL está definida", () => {
    // Arrange + Act
    const mode = resolveDbMode({
      DATABASE_URL: "postgres://localhost/blog",
      NODE_ENV: "production",
    });

    // Assert
    expect(mode).toBe("postgres");
  });

  it("Deve priorizar Postgres mesmo em modo de teste quando DATABASE_URL existe", () => {
    // Arrange + Act
    const mode = resolveDbMode({
      DATABASE_URL: "postgres://localhost/blog",
      NODE_ENV: "test",
    });

    // Assert
    expect(mode).toBe("postgres");
  });

  it("Deve usar in-memory quando NODE_ENV é test e não há DATABASE_URL", () => {
    // Arrange + Act
    const mode = resolveDbMode({ NODE_ENV: "test" });

    // Assert
    expect(mode).toBe("in-memory");
  });

  it("Deve usar in-memory quando USE_IN_MEMORY é 'true' e não há DATABASE_URL", () => {
    // Arrange + Act
    const mode = resolveDbMode({
      NODE_ENV: "production",
      USE_IN_MEMORY: "true",
    });

    // Assert
    expect(mode).toBe("in-memory");
  });

  it("Deve lançar erro fora do modo de teste quando DATABASE_URL está ausente", () => {
    // Arrange + Act + Assert
    expect(() => resolveDbMode({ NODE_ENV: "production" })).toThrowError(
      /DATABASE_URL is required/,
    );
  });
});
