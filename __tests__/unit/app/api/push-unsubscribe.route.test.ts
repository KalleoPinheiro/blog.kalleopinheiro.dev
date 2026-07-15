// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/services/session", () => ({
  requireApiSession: vi.fn(),
}));

import { POST } from "@/app/api/push/unsubscribe/route";
import { hashPassword } from "@/modules/auth/services/password";
import { requireApiSession } from "@/modules/auth/services/session";
import { getPushSubscriptionRepository } from "@/modules/curation/data/push-subscription.repository";
import { getDb } from "@/modules/shared/database/client";
import { users } from "@/modules/shared/database/schema/users";
import { truncateAllTables } from "../../../setup/test-db";

const sessionMock = vi.mocked(requireApiSession);

const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";

const ENDPOINT = "https://push.example.com/abc";

/** `push_subscriptions.user_id` FKs to `users` — seeds both potential owners. */
async function seedUsers(): Promise<void> {
  await getDb()
    .insert(users)
    .values([
      {
        id: adminClaims.sub,
        email: adminClaims.email,
        name: adminClaims.name,
        role: adminClaims.role,
        passwordHash: hashPassword("admin123"),
      },
      {
        id: OTHER_USER_ID,
        email: "other@blog.dev",
        name: "Outro",
        role: "admin",
        passwordHash: hashPassword("other123"),
      },
    ]);
}

function jsonRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("http://localhost/api/push/unsubscribe", {
    method: "POST",
    headers: { "sec-fetch-site": "same-origin", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(async () => {
  sessionMock.mockReset();
  await truncateAllTables();
  await seedUsers();
});

async function seedSubscription(): Promise<void> {
  await getPushSubscriptionRepository().register({
    userId: adminClaims.sub,
    endpoint: ENDPOINT,
    p256dh: "p256dh-key",
    auth: "auth-secret",
    userAgent: null,
  });
}

describe("Dado o POST /api/push/unsubscribe", () => {
  it("Deve responder 401 sem sessão", async () => {
    sessionMock.mockResolvedValue(null);
    expect((await POST(jsonRequest({ endpoint: ENDPOINT }))).status).toBe(401);
  });

  it("Deve remover a inscrição existente e responder removed: true", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);
    await seedSubscription();

    // Act
    const response = await POST(jsonRequest({ endpoint: ENDPOINT }));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.data.removed).toBe(true);
    expect(
      await getPushSubscriptionRepository().findByUserId(adminClaims.sub),
    ).toHaveLength(0);
  });

  it("Deve ser idempotente (removed: false) quando o endpoint não existe", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const body = await (await POST(jsonRequest({ endpoint: ENDPOINT }))).json();
    expect(body.data.removed).toBe(false);
  });

  it("Deve não remover a inscrição de outro usuário (escopo por sessão)", async () => {
    // Arrange: subscription belongs to a different user than the session
    sessionMock.mockResolvedValue(adminClaims);
    await getPushSubscriptionRepository().register({
      userId: OTHER_USER_ID,
      endpoint: ENDPOINT,
      p256dh: "p256dh-key",
      auth: "auth-secret",
      userAgent: null,
    });

    // Act
    const body = await (await POST(jsonRequest({ endpoint: ENDPOINT }))).json();

    // Assert: not removed, the other user's subscription survives
    expect(body.data.removed).toBe(false);
    expect(
      await getPushSubscriptionRepository().findByUserId(OTHER_USER_ID),
    ).toHaveLength(1);
  });

  it("Deve responder 400 quando o endpoint é inválido", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    expect((await POST(jsonRequest({ endpoint: "nope" }))).status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    expect((await POST(jsonRequest("{not json"))).status).toBe(400);
  });

  it("Deve responder 403 quando a requisição não é same-origin (S3)", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const response = await POST(
      jsonRequest({ endpoint: ENDPOINT }, { "sec-fetch-site": "cross-site" }),
    );
    expect(response.status).toBe(403);
  });
});
