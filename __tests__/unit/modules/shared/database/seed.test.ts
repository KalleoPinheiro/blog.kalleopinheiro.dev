import { describe, expect, it } from "vitest";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

describe("Dado o getDatabase (banco em memória semeado)", () => {
  it("Deve semear posts e o usuário admin", () => {
    // Act
    const db = getDatabase();

    // Assert
    expect(db.posts.size).toBeGreaterThan(0);
    expect(db.users.size).toBeGreaterThan(0);
  });

  it("Deve retornar sempre o mesmo singleton", () => {
    // Act & Assert
    expect(getDatabase()).toBe(getDatabase());
  });

  it("Deve conter o post curado em destaque", () => {
    // Act
    const posts = Array.from(getDatabase().posts.values());

    // Assert
    expect(
      posts.some((post) => post.slug === "rsc-mental-model" && post.featured),
    ).toBe(true);
  });
});
