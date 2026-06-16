import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("web-push", () => {
  class WebPushError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number) {
      super(message);
      this.statusCode = statusCode;
    }
  }
  return {
    default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
    WebPushError,
  };
});

import webpush, { WebPushError } from "web-push";
import {
  isPushConfigured,
  sendPush,
} from "@/modules/notifications/services/web-push.service";
import { logger } from "@/modules/shared/logging/logger";

const subscription = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  endpoint: "https://push.example.com/abc",
  p256dh: "p256dh-key",
  auth: "auth-secret",
  userAgent: null,
  createdAt: "2026-06-10T00:00:00.000Z",
  updatedAt: "2026-06-10T00:00:00.000Z",
};

const payload = { title: "Novo rascunho", body: "Revisar", url: "/admin" };

/** Builds a WebPushError with the given HTTP status (full 5-arg signature). */
function webPushError(statusCode: number): WebPushError {
  return new WebPushError(
    "push failed",
    statusCode,
    {} as never,
    "",
    subscription.endpoint,
  );
}

function stubVapidEnv() {
  vi.stubEnv("VAPID_SUBJECT", "mailto:admin@blog.dev");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public-key");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private-key");
}

beforeEach(() => {
  vi.mocked(webpush.setVapidDetails).mockReset();
  vi.mocked(webpush.sendNotification).mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o isPushConfigured", () => {
  it("Deve ser true quando todas as variáveis VAPID estão presentes", () => {
    stubVapidEnv();
    expect(isPushConfigured()).toBe(true);
  });

  it("Deve ser false quando falta a chave privada", () => {
    vi.stubEnv("VAPID_SUBJECT", "mailto:admin@blog.dev");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public-key");
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect(isPushConfigured()).toBe(false);
  });
});

describe("Dado o sendPush", () => {
  it("Deve configurar o VAPID e enviar a notificação quando configurado", async () => {
    // Arrange
    stubVapidEnv();
    vi.mocked(webpush.sendNotification).mockResolvedValue({} as never);

    // Act
    const result = await sendPush(subscription, payload);

    // Assert
    expect(result).toEqual({ status: "sent" });
    expect(webpush.setVapidDetails).toHaveBeenCalledWith(
      "mailto:admin@blog.dev",
      "public-key",
      "private-key",
    );
    expect(webpush.sendNotification).toHaveBeenCalledWith(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
    );
  });

  it("Deve retornar 'error' sem enviar quando o VAPID não está configurado", async () => {
    // Arrange: no env
    // Act
    const result = await sendPush(subscription, payload);

    // Assert
    expect(result).toEqual({ status: "error" });
    expect(webpush.setVapidDetails).not.toHaveBeenCalled();
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it("Deve retornar 'gone' quando a inscrição expirou (410)", async () => {
    // Arrange
    stubVapidEnv();
    vi.mocked(webpush.sendNotification).mockRejectedValue(webPushError(410));

    // Act
    const result = await sendPush(subscription, payload);

    // Assert
    expect(result).toEqual({ status: "gone" });
  });

  it("Deve retornar 'gone' quando a inscrição não existe (404)", async () => {
    // Arrange
    stubVapidEnv();
    vi.mocked(webpush.sendNotification).mockRejectedValue(webPushError(404));

    // Act
    const result = await sendPush(subscription, payload);

    // Assert
    expect(result).toEqual({ status: "gone" });
  });

  it("Deve retornar 'error' em falha transitória (500)", async () => {
    // Arrange
    stubVapidEnv();
    vi.mocked(webpush.sendNotification).mockRejectedValue(webPushError(500));

    // Act
    const result = await sendPush(subscription, payload);

    // Assert
    expect(result).toEqual({ status: "error" });
  });

  it("Deve retornar 'error' quando o erro não é um WebPushError", async () => {
    // Arrange
    stubVapidEnv();
    vi.mocked(webpush.sendNotification).mockRejectedValue(
      new Error("network down"),
    );

    // Act
    const result = await sendPush(subscription, payload);

    // Assert
    expect(result).toEqual({ status: "error" });
  });

  it("Deve logar warn com o status code quando o envio falha (sem vazar o endpoint)", async () => {
    // Arrange
    stubVapidEnv();
    vi.mocked(webpush.sendNotification).mockRejectedValue(webPushError(500));
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

    // Act
    await sendPush(subscription, payload);

    // Assert: only the status code is recorded, never the secret endpoint.
    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "push-delivery", statusCode: 500 }),
      "push send failed",
    );
    const [fields] = warnSpy.mock.calls[0];
    expect(JSON.stringify(fields)).not.toContain(subscription.endpoint);
    warnSpy.mockRestore();
  });
});
