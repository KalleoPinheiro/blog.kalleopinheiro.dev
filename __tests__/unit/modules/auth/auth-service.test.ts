// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { PostgresLoginAttemptRepository } from "@/modules/auth/data/login-attempt.repository";
import type { UserRepository } from "@/modules/auth/data/user.repository";
import type { User } from "@/modules/auth/domain/auth.types";
import {
  authenticate,
  authenticateWithThrottle,
  MAX_LOGIN_ATTEMPTS,
  requireRole,
} from "@/modules/auth/services/auth-service";
import { hashPassword } from "@/modules/auth/services/password";
import { getDb } from "@/modules/shared/database/client";
import { truncateAllTables } from "../../../setup/test-db";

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

describe("Dado o authenticateWithThrottle", () => {
  let attempts: PostgresLoginAttemptRepository;

  beforeEach(async () => {
    await truncateAllTables();
    attempts = new PostgresLoginAttemptRepository(getDb());
  });

  const creds = { email: "admin@blog.dev", password: "admin123" };
  const wrong = { email: "admin@blog.dev", password: "errada" };

  it("Deve retornar ok e limpar as tentativas quando as credenciais são válidas", async () => {
    // Arrange
    await attempts.record("admin@blog.dev");

    // Act
    const result = await authenticateWithThrottle(
      creds,
      fakeRepository,
      attempts,
    );

    // Assert
    expect(result.ok).toBe(true);
    expect(await attempts.countSince("admin@blog.dev", new Date(0))).toBe(0);
  });

  it("Deve retornar invalid e registrar a tentativa quando a senha está errada", async () => {
    // Act
    const result = await authenticateWithThrottle(
      wrong,
      fakeRepository,
      attempts,
    );

    // Assert
    expect(result).toEqual({ ok: false, reason: "invalid" });
    expect(await attempts.countSince("admin@blog.dev", new Date(0))).toBe(1);
  });

  it("Deve retornar rate_limited quando o limite é atingido, sem checar a senha", async () => {
    // Arrange: fill the window to the threshold
    for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i += 1) {
      await attempts.record("admin@blog.dev");
    }

    // Act: even valid credentials are blocked while throttled
    const result = await authenticateWithThrottle(
      creds,
      fakeRepository,
      attempts,
    );

    // Assert
    expect(result).toEqual({ ok: false, reason: "rate_limited" });
  });

  it("Deve normalizar o identificador por email (case-insensitive)", async () => {
    // Arrange: failures recorded under a differently-cased email
    for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i += 1) {
      await attempts.record("admin@blog.dev");
    }

    // Act: same email, upper-cased, must hit the same throttle bucket
    const result = await authenticateWithThrottle(
      { email: "ADMIN@blog.dev", password: "admin123" },
      fakeRepository,
      attempts,
    );

    // Assert
    expect(result).toEqual({ ok: false, reason: "rate_limited" });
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
