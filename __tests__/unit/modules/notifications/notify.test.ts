import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/notifications/services/web-push.service", () => ({
  isPushConfigured: vi.fn(),
  sendPush: vi.fn(),
}));

vi.mock("@/modules/notifications/services/telegram.service", () => ({
  isTelegramConfigured: vi.fn(),
  sendTelegram: vi.fn(),
}));

import * as userRepoModule from "@/modules/auth/data/user.repository";
import * as pushRepoModule from "@/modules/curation/data/push-subscription.repository";
import {
  notifyDraftPublished,
  notifyNewSubmission,
  notifyRoutineFailing,
} from "@/modules/notifications/services/notify";
import {
  isTelegramConfigured,
  sendTelegram,
} from "@/modules/notifications/services/telegram.service";
import {
  isPushConfigured,
  sendPush,
} from "@/modules/notifications/services/web-push.service";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import { logger } from "@/modules/shared/logging/logger";

const { getUserRepository } = userRepoModule;
const { getPushSubscriptionRepository } = pushRepoModule;

const configuredMock = vi.mocked(isPushConfigured);
const sendPushMock = vi.mocked(sendPush);
const telegramConfiguredMock = vi.mocked(isTelegramConfigured);
const sendTelegramMock = vi.mocked(sendTelegram);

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
  telegramConfiguredMock.mockReset();
  sendTelegramMock.mockReset();
  configuredMock.mockReturnValue(true);
  sendPushMock.mockResolvedValue({ status: "sent" });
  telegramConfiguredMock.mockReturnValue(false);
  sendTelegramMock.mockResolvedValue({ status: "sent" });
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
      expect.objectContaining({
        title: "Nova proposta",
        body: "Título",
        url: "/admin/curation/proposals/x",
      }),
    );
  });

  it("Deve incluir o deep-link e os botões aprovar/rejeitar quando kind é proposal", async () => {
    // Arrange
    await registerAdminSubscription();

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "abc", title: "T" });

    // Assert
    const [, payload] = sendPushMock.mock.calls[0];
    expect(payload.url).toBe("/admin/curation/proposals/abc");
    expect(payload.kind).toBe("proposal");
    expect(payload.id).toBe("abc");
    expect(payload.actions).toEqual([
      { action: "approve", title: "Aprovar" },
      { action: "reject", title: "Rejeitar" },
    ]);
  });

  it("Deve incluir só o botão aprovar e o deep-link de draft quando kind é draft", async () => {
    // Arrange
    await registerAdminSubscription();

    // Act
    await notifyNewSubmission({ kind: "draft", id: "def", title: "T" });

    // Assert
    const [, payload] = sendPushMock.mock.calls[0];
    expect(payload.url).toBe("/admin/curation/drafts/def");
    expect(payload.actions).toEqual([{ action: "approve", title: "Aprovar" }]);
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
    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    // Act + Assert: the failure is swallowed, the caller is never rejected
    await expect(
      notifyNewSubmission({ kind: "proposal", id: "x", title: "T" }),
    ).resolves.toBeUndefined();
    // …but it is logged for observability instead of silently dropped.
    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "push-delivery" }),
      "admin push fan-out failed",
    );
    errorSpy.mockRestore();
    repoSpy.mockRestore();
  });

  it("Deve contar como error (sem lançar) quando a remoção de uma inscrição 'gone' falha", async () => {
    // Arrange: send reports 'gone', but pruning the subscription rejects.
    sendPushMock.mockResolvedValue({ status: "gone" });
    const repoSpy = vi
      .spyOn(pushRepoModule, "getPushSubscriptionRepository")
      .mockReturnValue({
        register: vi.fn(),
        findByUserId: vi.fn().mockResolvedValue([{ endpoint: ENDPOINT }]),
        removeByEndpoint: vi.fn().mockRejectedValue(new Error("prune failed")),
      } as never);
    const infoSpy = vi.spyOn(logger, "info").mockImplementation(() => {});

    // Act + Assert: a prune rejection is tallied as an error, never rethrown.
    await expect(
      notifyNewSubmission({ kind: "proposal", id: "x", title: "T" }),
    ).resolves.toBeUndefined();
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "push-delivery", total: 1, error: 1 }),
      "admin push fan-out complete",
    );
    infoSpy.mockRestore();
    repoSpy.mockRestore();
  });

  it("Deve logar o tally do fan-out quando a entrega completa", async () => {
    // Arrange
    await registerAdminSubscription();
    const infoSpy = vi.spyOn(logger, "info").mockImplementation(() => {});

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert
    expect(infoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: "push-delivery",
        total: 1,
        sent: 1,
        gone: 0,
        error: 0,
      }),
      "admin push fan-out complete",
    );
    infoSpy.mockRestore();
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

describe("Dado o notifyRoutineFailing", () => {
  it("Deve enviar push de alerta ao admin com a contagem de falhas", async () => {
    // Arrange
    await registerAdminSubscription();

    // Act
    await notifyRoutineFailing({ routine: "ingest", consecutiveFailures: 3 });

    // Assert
    expect(sendPushMock).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: ENDPOINT }),
      expect.objectContaining({
        title: "Rotina falhando",
        url: "/admin/curation",
      }),
    );
    const [, payload] = sendPushMock.mock.calls[0];
    expect(payload.body).toContain("ingest");
    expect(payload.body).toContain("3");
  });
});

describe("Dado o fallback do Telegram", () => {
  it("Deve acionar o Telegram quando o push não está configurado", async () => {
    // Arrange
    configuredMock.mockReturnValue(false);
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "Título" });

    // Assert
    expect(sendTelegramMock).toHaveBeenCalledTimes(1);
    expect(sendTelegramMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Nova proposta",
        body: "Título",
        url: "/admin/curation/proposals/x",
      }),
    );
  });

  it("Deve acionar o Telegram quando o admin não tem inscrições", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert
    expect(sendPushMock).not.toHaveBeenCalled();
    expect(sendTelegramMock).toHaveBeenCalledTimes(1);
  });

  it("Deve acionar o Telegram quando todos os envios push falham", async () => {
    // Arrange
    await registerAdminSubscription();
    sendPushMock.mockResolvedValue({ status: "error" });
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert
    expect(sendTelegramMock).toHaveBeenCalledTimes(1);
  });

  it("Deve não acionar o Telegram quando o push entrega ao menos um device", async () => {
    // Arrange
    await registerAdminSubscription();
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert
    expect(sendPushMock).toHaveBeenCalledTimes(1);
    expect(sendTelegramMock).not.toHaveBeenCalled();
  });

  it("Deve ser no-op quando nem push nem Telegram estão configurados", async () => {
    // Arrange
    configuredMock.mockReturnValue(false);
    telegramConfiguredMock.mockReturnValue(false);

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });

    // Assert
    expect(sendTelegramMock).not.toHaveBeenCalled();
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
