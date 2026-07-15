// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { PostgresLoginAttemptRepository } from "@/modules/auth/data/login-attempt.repository";
import { getDb } from "@/modules/shared/database/client";
import { truncateAllTables } from "../../../setup/test-db";

const EMAIL = "admin@blog.dev";

describe("Dado o PostgresLoginAttemptRepository", () => {
  let repository: PostgresLoginAttemptRepository;

  beforeEach(async () => {
    await truncateAllTables();
    repository = new PostgresLoginAttemptRepository(getDb());
  });

  it("Deve contar as tentativas do identificador quando estão dentro da janela", async () => {
    // Arrange
    await repository.record(EMAIL);
    await repository.record(EMAIL);
    await repository.record("outro@blog.dev");

    // Act
    const count = await repository.countSince(EMAIL, new Date(0));

    // Assert
    expect(count).toBe(2);
  });

  it("Deve ignorar as tentativas quando since está no futuro", async () => {
    // Arrange
    await repository.record(EMAIL);

    // Act: a `since` in the future excludes the just-recorded attempt
    const count = await repository.countSince(
      EMAIL,
      new Date(Date.now() + 60_000),
    );

    // Assert
    expect(count).toBe(0);
  });

  it("Deve limpar somente as tentativas quando o identificador é informado", async () => {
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
