import { describe, expect, it } from "vitest";
import { getUserRepository } from "@/modules/auth/data/user.repository";

describe("Dado o getUserRepository", () => {
  it("Deve encontrar o admin semeado por e-mail e por id", async () => {
    // Arrange
    const repository = getUserRepository();
    const email = process.env.AUTH_ADMIN_EMAIL ?? "admin@blog.dev";

    // Act
    const user = await repository.findByEmail(email);

    // Assert
    expect(user?.role).toBe("admin");
    expect(await repository.findById(user?.id ?? "")).toEqual(user);
  });

  it("Deve retornar undefined para e-mail inexistente", async () => {
    expect(
      await getUserRepository().findByEmail("ninguem@x.com"),
    ).toBeUndefined();
  });
});
