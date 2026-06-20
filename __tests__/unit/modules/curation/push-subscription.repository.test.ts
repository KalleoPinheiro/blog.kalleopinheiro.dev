import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryPushSubscriptionRepository } from "@/modules/curation/data/push-subscription.repository";
import type { CreatePushSubscriptionInput } from "@/modules/curation/domain/curation.types";

const USER_ID = "11111111-1111-4111-8111-111111111111";

const input: CreatePushSubscriptionInput = {
  userId: USER_ID,
  endpoint: "https://push.example.com/abc",
  p256dh: "key",
  auth: "secret",
  userAgent: "Firefox",
};

describe("Dado o InMemoryPushSubscriptionRepository", () => {
  let repository: InMemoryPushSubscriptionRepository;

  beforeEach(() => {
    repository = new InMemoryPushSubscriptionRepository(new Map());
  });

  it("Deve registrar uma nova inscrição com id e timestamps", async () => {
    const created = await repository.register(input);
    expect(created.id).toMatch(/[0-9a-f-]{36}/);
    expect(created.endpoint).toBe(input.endpoint);
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve fazer upsert pelo endpoint, atualizando as chaves sem duplicar", async () => {
    const first = await repository.register(input);
    const second = await repository.register({
      ...input,
      p256dh: "nova-chave",
      userAgent: "Chrome",
    });

    expect(second.id).toBe(first.id);
    expect(second.p256dh).toBe("nova-chave");
    expect(second.userAgent).toBe("Chrome");
    expect(await repository.findByUserId(USER_ID)).toHaveLength(1);
  });

  it("Deve listar as inscrições de um usuário", async () => {
    await repository.register(input);
    await repository.register({
      ...input,
      endpoint: "https://push.example.com/def",
    });
    expect(await repository.findByUserId(USER_ID)).toHaveLength(2);
    expect(await repository.findByUserId("outro")).toHaveLength(0);
  });

  it("Deve remover pelo endpoint retornando true", async () => {
    await repository.register(input);
    expect(await repository.removeByEndpoint(input.endpoint)).toBe(true);
    expect(await repository.findByUserId(USER_ID)).toHaveLength(0);
  });

  it("Deve retornar false ao remover um endpoint inexistente", async () => {
    expect(await repository.removeByEndpoint("https://x.com/none")).toBe(false);
  });

  it("Deve remover pelo endpoint quando pertence ao usuário informado", async () => {
    // Arrange
    await repository.register(input);

    // Act
    const removed = await repository.removeByEndpointForUser(
      input.endpoint,
      USER_ID,
    );

    // Assert
    expect(removed).toBe(true);
    expect(await repository.findByUserId(USER_ID)).toHaveLength(0);
  });

  it("Deve não remover quando o endpoint pertence a outro usuário (IDOR)", async () => {
    // Arrange
    await repository.register(input);

    // Act
    const removed = await repository.removeByEndpointForUser(
      input.endpoint,
      "outro-usuario",
    );

    // Assert
    expect(removed).toBe(false);
    expect(await repository.findByUserId(USER_ID)).toHaveLength(1);
  });
});
