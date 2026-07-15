// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "@/modules/auth/services/password";
import {
  getPushSubscriptionRepository,
  PostgresPushSubscriptionRepository,
} from "@/modules/curation/data/push-subscription.repository";
import type { CreatePushSubscriptionInput } from "@/modules/curation/domain/curation.types";
import { getDb } from "@/modules/shared/database/client";
import { users } from "@/modules/shared/database/schema/users";
import { truncateAllTables } from "../../../setup/test-db";

/** Subscriptions require a real User row (FK, spec §1.4) — seeds one per test. */
async function seedUserId(): Promise<string> {
  const rows = await getDb()
    .insert(users)
    .values({
      email: "admin@blog.dev",
      name: "Admin",
      role: "admin",
      passwordHash: hashPassword("admin123"),
    })
    .returning({ id: users.id });
  return rows[0].id;
}

describe("Dado o PostgresPushSubscriptionRepository", () => {
  let userId: string;
  let input: CreatePushSubscriptionInput;

  beforeEach(async () => {
    await truncateAllTables();
    userId = await seedUserId();
    input = {
      userId,
      endpoint: "https://push.example.com/abc",
      p256dh: "key",
      auth: "secret",
      userAgent: "Firefox",
    };
  });

  it("Deve retornar o adapter Postgres via getPushSubscriptionRepository", () => {
    // Act + Assert
    expect(getPushSubscriptionRepository()).toBeInstanceOf(
      PostgresPushSubscriptionRepository,
    );
  });

  it("Deve registrar uma nova inscrição com id e timestamps", async () => {
    // Act
    const created = await getPushSubscriptionRepository().register(input);

    // Assert
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.endpoint).toBe(input.endpoint);
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve fazer upsert pelo endpoint, atualizando as chaves sem duplicar", async () => {
    // Arrange
    const first = await getPushSubscriptionRepository().register(input);

    // Act
    const second = await getPushSubscriptionRepository().register({
      ...input,
      p256dh: "nova-chave",
      userAgent: "Chrome",
    });

    // Assert
    expect(second.id).toBe(first.id);
    expect(second.p256dh).toBe("nova-chave");
    expect(second.userAgent).toBe("Chrome");
    expect(
      await getPushSubscriptionRepository().findByUserId(userId),
    ).toHaveLength(1);
  });

  it("Deve listar as inscrições de um usuário", async () => {
    // Arrange
    await getPushSubscriptionRepository().register(input);
    await getPushSubscriptionRepository().register({
      ...input,
      endpoint: "https://push.example.com/def",
    });

    // Act + Assert
    expect(
      await getPushSubscriptionRepository().findByUserId(userId),
    ).toHaveLength(2);
    expect(
      await getPushSubscriptionRepository().findByUserId(
        "99999999-9999-4999-8999-999999999999",
      ),
    ).toHaveLength(0);
  });

  it("Deve remover pelo endpoint retornando true", async () => {
    // Arrange
    await getPushSubscriptionRepository().register(input);

    // Act + Assert
    expect(
      await getPushSubscriptionRepository().removeByEndpoint(input.endpoint),
    ).toBe(true);
    expect(
      await getPushSubscriptionRepository().findByUserId(userId),
    ).toHaveLength(0);
  });

  it("Deve retornar false ao remover um endpoint inexistente", async () => {
    // Act + Assert
    expect(
      await getPushSubscriptionRepository().removeByEndpoint(
        "https://x.com/none",
      ),
    ).toBe(false);
  });

  it("Deve remover pelo endpoint quando pertence ao usuário informado", async () => {
    // Arrange
    await getPushSubscriptionRepository().register(input);

    // Act
    const removed =
      await getPushSubscriptionRepository().removeByEndpointForUser(
        input.endpoint,
        userId,
      );

    // Assert
    expect(removed).toBe(true);
    expect(
      await getPushSubscriptionRepository().findByUserId(userId),
    ).toHaveLength(0);
  });

  it("Deve não remover quando o endpoint pertence a outro usuário (IDOR)", async () => {
    // Arrange
    await getPushSubscriptionRepository().register(input);

    // Act
    const removed =
      await getPushSubscriptionRepository().removeByEndpointForUser(
        input.endpoint,
        "99999999-9999-4999-8999-999999999999",
      );

    // Assert
    expect(removed).toBe(false);
    expect(
      await getPushSubscriptionRepository().findByUserId(userId),
    ).toHaveLength(1);
  });
});
