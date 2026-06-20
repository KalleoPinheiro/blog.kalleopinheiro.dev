import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryLoginAttemptRepository } from "@/modules/auth/data/login-attempt.repository";

const EMAIL = "admin@blog.dev";

describe("Dado o InMemoryLoginAttemptRepository", () => {
  let repository: InMemoryLoginAttemptRepository;

  beforeEach(() => {
    repository = new InMemoryLoginAttemptRepository(new Map());
  });

  it("Deve contar as tentativas do identificador a partir de since", async () => {
    // Arrange
    await repository.record(EMAIL);
    await repository.record(EMAIL);
    await repository.record("outro@blog.dev");

    // Act
    const count = await repository.countSince(EMAIL, new Date(0));

    // Assert
    expect(count).toBe(2);
  });

  it("Deve ignorar tentativas anteriores à janela (since no futuro)", async () => {
    // Arrange
    await repository.record(EMAIL);

    // Act: a `since` in the future excludes the just-recorded attempt
    const count = await repository.countSince(
      EMAIL,
      new Date(Date.now() + 1000),
    );

    // Assert
    expect(count).toBe(0);
  });

  it("Deve limpar somente as tentativas do identificador informado", async () => {
    // Arrange
    await repository.record(EMAIL);
    await repository.record("outro@blog.dev");

    // Act
    await repository.clear(EMAIL);

    // Assert
    expect(await repository.countSince(EMAIL, new Date(0))).toBe(0);
    expect(await repository.countSince("outro@blog.dev", new Date(0))).toBe(1);
  });
});
