// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  getUserRepository,
  PostgresUserRepository,
} from "@/modules/auth/data/user.repository";
import { hashPassword } from "@/modules/auth/services/password";
import { getDb } from "@/modules/shared/database/client";
import { users } from "@/modules/shared/database/schema/users";
import { truncateAllTables } from "../../../setup/test-db";

const ADMIN_EMAIL = "admin@blog.dev";

async function seedAdmin(): Promise<string> {
  const rows = await getDb()
    .insert(users)
    .values({
      email: ADMIN_EMAIL,
      name: "Admin",
      role: "admin",
      passwordHash: hashPassword("admin123"),
    })
    .returning({ id: users.id });
  return rows[0].id;
}

describe("Dado o getUserRepository", () => {
  beforeEach(truncateAllTables);

  it("Deve retornar o adapter Postgres via getUserRepository", () => {
    // Act + Assert
    expect(getUserRepository()).toBeInstanceOf(PostgresUserRepository);
  });

  it("Deve encontrar um usuário semeado por e-mail e por id", async () => {
    // Arrange
    const id = await seedAdmin();

    // Act
    const user = await getUserRepository().findByEmail(ADMIN_EMAIL);

    // Assert
    expect(user?.id).toBe(id);
    expect(user?.role).toBe("admin");
    expect(await getUserRepository().findById(id)).toEqual(user);
  });

  it("Deve retornar undefined para e-mail inexistente", async () => {
    expect(
      await getUserRepository().findByEmail("ninguem@x.com"),
    ).toBeUndefined();
  });

  it("Deve retornar undefined para id inexistente", async () => {
    expect(
      await getUserRepository().findById(
        "99999999-9999-4999-8999-999999999999",
      ),
    ).toBeUndefined();
  });
});
