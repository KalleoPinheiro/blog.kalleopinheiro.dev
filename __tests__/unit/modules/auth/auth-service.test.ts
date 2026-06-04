import { describe, expect, it } from "vitest";
import type { UserRepository } from "@/modules/auth/data/user.repository";
import type { User } from "@/modules/auth/domain/auth.types";
import {
  authenticate,
  requireRole,
} from "@/modules/auth/services/auth-service";
import { hashPassword } from "@/modules/auth/services/password";

const admin: User = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin",
  passwordHash: hashPassword("admin123"),
};

const fakeRepository: UserRepository = {
  async findByEmail(email) {
    return email === admin.email ? admin : undefined;
  },
  async findById(id) {
    return id === admin.id ? admin : undefined;
  },
};

describe("Dado o authenticate", () => {
  it("Deve retornar claims com credenciais válidas", async () => {
    // Act
    const claims = await authenticate(
      { email: "admin@blog.dev", password: "admin123" },
      fakeRepository,
    );

    // Assert
    expect(claims).toMatchObject({ sub: admin.id, role: "admin" });
  });

  it("Deve retornar null para senha errada", async () => {
    expect(
      await authenticate(
        { email: "admin@blog.dev", password: "errada" },
        fakeRepository,
      ),
    ).toBeNull();
  });

  it("Deve retornar null para usuário inexistente", async () => {
    expect(
      await authenticate({ email: "x@y.com", password: "a" }, fakeRepository),
    ).toBeNull();
  });

  it("Deve retornar null para payload inválido", async () => {
    expect(await authenticate({ email: "nope" }, fakeRepository)).toBeNull();
  });
});

describe("Dado o requireRole", () => {
  it("Deve autorizar a role correta", () => {
    expect(
      requireRole(
        { sub: admin.id, email: admin.email, name: "Admin", role: "admin" },
        "admin",
      ),
    ).toBe(true);
  });

  it("Deve negar quando os claims são nulos", () => {
    expect(requireRole(null, "admin")).toBe(false);
  });
});
