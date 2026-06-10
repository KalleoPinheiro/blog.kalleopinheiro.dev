import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/notifications/services/web-push.service", () => ({
  isPushConfigured: vi.fn(),
  sendPush: vi.fn(),
}));

import * as userRepoModule from "@/modules/auth/data/user.repository";
import * as pushRepoModule from "@/modules/curation/data/push-subscription.repository";
import {
  notifyDraftPublished,
  notifyNewSubmission,
} from "@/modules/notifications/services/notify";
import {
  isPushConfigured,
  sendPush,
} from "@/modules/notifications/services/web-push.service";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const { getUserRepository } = userRepoModule;
const { getPushSubscriptionRepository } = pushRepoModule;

const configuredMock = vi.mocked(isPushConfigured);
const sendPushMock = vi.mocked(sendPush);

const ENDPOINT = "https://push.example.com/abc";

async function adminId(): Promise<string> {
  const admin = await getUserRepository().findByEmail(
    process.env.AUTH_ADMIN_EMAIL ?? "admin@blog.dev",
  );
  if (!admin) {
    throw new Error("seeded admin missing");
  }
  return admin.id;
}

async function registerAdminSubscription(endpoint = ENDPOINT): Promise<void> {
  await getPushSubscriptionRepository().register({
    userId: await adminId(),
    endpoint,
    p256dh: "p256dhkey",
    auth: "authsecret",
    userAgent: null,
  });
}

beforeEach(() => {
  configuredMock.mockReset();
  sendPushMock.mockReset();
  configuredMock.mockReturnValue(true);
  sendPushMock.mockResolvedValue({ status: "sent" });
  getDatabase().pushSubscriptions.clear();
});

describe("Dado o notifyNewSubmission", () => {
  it("Deve enviar push para a inscrição do admin com o payload da proposta", async () => {
    // Arrange
    await registerAdminSubscription();

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "Título" });

    // Assert
    expect(sendPushMock).toHaveBeenCalledTimes(1);
    expect(sendPushMock).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: ENDPOINT }),
      { title: "Nova proposta", body: "Título", url: "/admin/curation" },
    );
  });

  it("Deve usar o título 'Novo rascunho' quando kind é draft", async () => {
    await registerAdminSubscription();
    await notifyNewSubmission({ kind: "draft", id: "x", title: "Rascunho" });
    expect(sendPushMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ title: "Novo rascunho" }),
    );
  });

  it("Deve não enviar (nem consultar o admin) quando o push não está configurado", async () => {
    // Arrange: spy created after setup so only the notify call is observed
    configuredMock.mockReturnValue(false);
    await registerAdminSubscription();
    const getUserRepoSpy = vi.spyOn(userRepoModule, "getUserRepository");

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert: short-circuits before any repository lookup
    expect(sendPushMock).not.toHaveBeenCalled();
    expect(getUserRepoSpy).not.toHaveBeenCalled();
    getUserRepoSpy.mockRestore();
  });

  it("Deve não lançar quando o repositório de inscrições falha (best-effort)", async () => {
    // Arrange: the subscription lookup rejects (e.g. a DB error)
    const repoSpy = vi
      .spyOn(pushRepoModule, "getPushSubscriptionRepository")
      .mockReturnValue({
        register: vi.fn(),
        findByUserId: vi.fn().mockRejectedValue(new Error("db down")),
        removeByEndpoint: vi.fn(),
      } as never);

    // Act + Assert: the failure is swallowed, the caller is never rejected
    await expect(
      notifyNewSubmission({ kind: "proposal", id: "x", title: "T" }),
    ).resolves.toBeUndefined();
    repoSpy.mockRestore();
  });

  it("Deve remover a inscrição quando o envio retorna 'gone'", async () => {
    // Arrange
    await registerAdminSubscription();
    sendPushMock.mockResolvedValue({ status: "gone" });

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert
    expect(getDatabase().pushSubscriptions.size).toBe(0);
  });

  it("Deve preservar a inscrição quando o envio falha de forma transitória", async () => {
    await registerAdminSubscription();
    sendPushMock.mockResolvedValue({ status: "error" });
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });
    expect(getDatabase().pushSubscriptions.size).toBe(1);
  });

  it("Deve ser no-op quando o admin não tem inscrições", async () => {
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });
    expect(sendPushMock).not.toHaveBeenCalled();
  });
});

describe("Dado o notifyDraftPublished", () => {
  it("Deve enviar push com o link do post publicado", async () => {
    // Arrange
    await registerAdminSubscription();

    // Act
    await notifyDraftPublished({
      postId: "11111111-1111-4111-8111-111111111111",
      title: "Meu Post",
      slug: "meu-post",
    });

    // Assert
    expect(sendPushMock).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: ENDPOINT }),
      { title: "Post publicado", body: "Meu Post", url: "/posts/meu-post" },
    );
  });
});
