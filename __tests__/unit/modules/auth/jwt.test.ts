// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { signSession, verifySession } from "@/modules/auth/services/jwt";

const claims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
});

describe("Dado o JWT de sessão (jose)", () => {
  it("Deve assinar e verificar o round-trip dos claims", async () => {
    // Act
    const token = await signSession(claims);
    const verified = await verifySession(token);

    // Assert
    expect(verified).toMatchObject(claims);
  });

  it("Deve retornar null para um token inválido", async () => {
    // Act & Assert
    expect(await verifySession("not.a.valid.token")).toBeNull();
  });
});
