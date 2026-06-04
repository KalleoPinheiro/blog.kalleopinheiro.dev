import { describe, expect, it } from "vitest";
import { credentialsSchema } from "@/modules/auth/domain/auth.schema";

describe("Dado o credentialsSchema", () => {
  it("Deve validar credenciais bem formadas", () => {
    // Act & Assert
    expect(
      credentialsSchema.safeParse({ email: "admin@blog.dev", password: "x" })
        .success,
    ).toBe(true);
  });

  it("Deve rejeitar um e-mail inválido", () => {
    // Act & Assert
    expect(
      credentialsSchema.safeParse({ email: "nope", password: "x" }).success,
    ).toBe(false);
  });

  it("Deve rejeitar senha vazia", () => {
    // Act & Assert
    expect(
      credentialsSchema.safeParse({ email: "a@b.com", password: "" }).success,
    ).toBe(false);
  });
});
