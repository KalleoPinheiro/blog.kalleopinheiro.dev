// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/notifications/services/web-push.service", () => ({
  isPushConfigured: vi.fn(),
  sendPush: vi.fn(),
}));

vi.mock("@/modules/notifications/services/telegram.service", () => ({
  isTelegramConfigured: vi.fn(),
  sendTelegram: vi.fn(),
  sendTelegramMessage: vi.fn(),
  siteOrigin: vi.fn(),
}));

import * as userRepoModule from "@/modules/auth/data/user.repository";
import { hashPassword } from "@/modules/auth/services/password";
import * as pushRepoModule from "@/modules/curation/data/push-subscription.repository";
import {
  notifyDailyDigest,
  notifyDraftPublished,
  notifyNewSubmission,
  notifyRoutineFailing,
} from "@/modules/notifications/services/notify";
import {
  isTelegramConfigured,
  sendTelegram,
  sendTelegramMessage,
  siteOrigin,
} from "@/modules/notifications/services/telegram.service";
import {
  isPushConfigured,
  sendPush,
} from "@/modules/notifications/services/web-push.service";
import { getDb } from "@/modules/shared/database/client";
import { users } from "@/modules/shared/database/schema/users";
import { logger } from "@/modules/shared/logging/logger";
import { truncateAllTables } from "../../../setup/test-db";

const { getUserRepository } = userRepoModule;
const { getPushSubscriptionRepository } = pushRepoModule;

const configuredMock = vi.mocked(isPushConfigured);
const sendPushMock = vi.mocked(sendPush);
const telegramConfiguredMock = vi.mocked(isTelegramConfigured);
const sendTelegramMock = vi.mocked(sendTelegram);
const sendTelegramMessageMock = vi.mocked(sendTelegramMessage);
const siteOriginMock = vi.mocked(siteOrigin);

const ENDPOINT = "https://push.example.com/abc";

/** notify.ts resolves the single admin by AUTH_ADMIN_EMAIL (default below). */
async function seedAdminUser(): Promise<string> {
  const rows = await getDb()
    .insert(users)
    .values({
      email: process.env.AUTH_ADMIN_EMAIL ?? "admin@blog.dev",
      name: "Admin",
      role: "admin",
      passwordHash: hashPassword("admin123"),
    })
    .returning({ id: users.id });
  return rows[0].id;
}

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

async function adminSubscriptionCount(): Promise<number> {
  return (await getPushSubscriptionRepository().findByUserId(await adminId()))
    .length;
}

beforeEach(async () => {
  configuredMock.mockReset();
  sendPushMock.mockReset();
  telegramConfiguredMock.mockReset();
  sendTelegramMock.mockReset();
  sendTelegramMessageMock.mockReset();
  siteOriginMock.mockReset();
  configuredMock.mockReturnValue(true);
  sendPushMock.mockResolvedValue({ status: "sent" });
  telegramConfiguredMock.mockReturnValue(false);
  sendTelegramMock.mockResolvedValue({ status: "sent" });
  sendTelegramMessageMock.mockResolvedValue({ status: "sent" });
  siteOriginMock.mockReturnValue(null);
  await truncateAllTables();
  await seedAdminUser();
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
    expect(await adminSubscriptionCount()).toBe(0);
  });

  it("Deve preservar a inscrição quando o envio falha de forma transitória", async () => {
    await registerAdminSubscription();
    sendPushMock.mockResolvedValue({ status: "error" });
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "T" });
    expect(await adminSubscriptionCount()).toBe(1);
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
  it("Deve acionar o Telegram quando o push não está configurado (draft)", async () => {
    // Arrange
    configuredMock.mockReturnValue(false);
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "draft", id: "x", title: "Título" });

    // Assert
    expect(sendTelegramMock).toHaveBeenCalledTimes(1);
    expect(sendTelegramMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Novo rascunho",
        body: "Título",
        url: "/admin/curation/drafts/x",
      }),
    );
  });

  it("Deve acionar o Telegram quando o admin não tem inscrições (draft)", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "draft", id: "x", title: "T" });

    // Assert
    expect(sendPushMock).not.toHaveBeenCalled();
    expect(sendTelegramMock).toHaveBeenCalledTimes(1);
  });

  it("Deve acionar o Telegram quando todos os envios push falham (draft)", async () => {
    // Arrange
    await registerAdminSubscription();
    sendPushMock.mockResolvedValue({ status: "error" });
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "draft", id: "x", title: "T" });

    // Assert
    expect(sendTelegramMock).toHaveBeenCalledTimes(1);
  });

  it("Deve suprimir o fallback do Telegram para propostas (spec 008 §3)", async () => {
    // Arrange: push undelivered AND Telegram configured — a proposal still
    // must not fall back, because its Telegram surface is the daily digest.
    configuredMock.mockReturnValue(false);
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "proposal", id: "x", title: "Título" });

    // Assert
    expect(sendTelegramMock).not.toHaveBeenCalled();
  });

  it("Deve não acionar o Telegram quando o push entrega ao menos um device", async () => {
    // Arrange
    await registerAdminSubscription();
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyNewSubmission({ kind: "draft", id: "x", title: "T" });

    // Assert
    expect(sendPushMock).toHaveBeenCalledTimes(1);
    expect(sendTelegramMock).not.toHaveBeenCalled();
  });

  it("Deve ser no-op quando nem push nem Telegram estão configurados", async () => {
    // Arrange
    configuredMock.mockReturnValue(false);
    telegramConfiguredMock.mockReturnValue(false);

    // Act
    await notifyNewSubmission({ kind: "draft", id: "x", title: "T" });

    // Assert
    expect(sendTelegramMock).not.toHaveBeenCalled();
  });
});

describe("Dado o notifyDailyDigest (spec 008 §3)", () => {
  const ITEMS = [
    {
      proposalId: "11111111-1111-4111-8111-111111111111",
      title: "IA na borda",
      sourceUrl: "https://a.dev/edge-ai",
    },
    {
      proposalId: "22222222-2222-4222-8222-222222222222",
      title: "Arquitetura hexagonal",
      sourceUrl: "https://b.dev/hexagonal",
    },
  ];

  it("Deve enviar direto ao Telegram mesmo com push configurado e entregando", async () => {
    // Arrange: push fully working — the digest must NOT be gated by it.
    await registerAdminSubscription();
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyDailyDigest(ITEMS);

    // Assert
    expect(sendTelegramMessageMock).toHaveBeenCalledTimes(1);
    expect(sendPushMock).not.toHaveBeenCalled();
  });

  it("Deve listar título e link da fonte de cada proposta na mensagem", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyDailyDigest(ITEMS);

    // Assert
    const [text] = sendTelegramMessageMock.mock.calls[0];
    expect(text).toContain("Temas de hoje (2)");
    expect(text).toContain("1. IA na borda");
    expect(text).toContain("Fonte: https://a.dev/edge-ai");
    expect(text).toContain("2. Arquitetura hexagonal");
    expect(text).toContain("Fonte: https://b.dev/hexagonal");
  });

  it("Deve incluir o deep link absoluto de revisão quando SITE_URL está definido", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);
    siteOriginMock.mockReturnValue("https://blog.example.com");

    // Act
    await notifyDailyDigest(ITEMS);

    // Assert
    const [text] = sendTelegramMessageMock.mock.calls[0];
    expect(text).toContain(
      "Revisar: https://blog.example.com/admin/curation/proposals/11111111-1111-4111-8111-111111111111",
    );
  });

  it("Deve omitir o deep link quando SITE_URL não está definido", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);
    siteOriginMock.mockReturnValue(null);

    // Act
    await notifyDailyDigest(ITEMS);

    // Assert
    const [text] = sendTelegramMessageMock.mock.calls[0];
    expect(text).not.toContain("Revisar:");
  });

  it("Deve ser no-op quando o Telegram não está configurado", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(false);

    // Act + Assert
    await expect(notifyDailyDigest(ITEMS)).resolves.toBeUndefined();
    expect(sendTelegramMessageMock).not.toHaveBeenCalled();
  });

  it("Deve ser no-op quando não há itens", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);

    // Act
    await notifyDailyDigest([]);

    // Assert
    expect(sendTelegramMessageMock).not.toHaveBeenCalled();
  });

  it("Deve não lançar quando o envio retorna error (best-effort)", async () => {
    // Arrange
    telegramConfiguredMock.mockReturnValue(true);
    sendTelegramMessageMock.mockResolvedValue({ status: "error" });

    // Act + Assert
    await expect(notifyDailyDigest(ITEMS)).resolves.toBeUndefined();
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
