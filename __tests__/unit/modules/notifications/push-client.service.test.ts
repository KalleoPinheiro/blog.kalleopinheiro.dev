import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  enablePushNotifications,
  isPushSupported,
  toSubscribePayload,
  urlBase64ToUint8Array,
} from "@/modules/notifications/services/push-client.service";

const VAPID_KEY = "AQID"; // base64url → bytes [1, 2, 3]

interface MockEnvOptions {
  permission?: NotificationPermission;
  fetchOk?: boolean;
  subscribeRejects?: boolean;
}

function fakeSubscription() {
  return {
    toJSON: () => ({
      endpoint: "https://push.example.com/e",
      keys: { p256dh: "pk", auth: "ak" },
    }),
  } as unknown as PushSubscription;
}

/** Installs a "push-supported" browser environment in jsdom. */
function mockSupportedBrowser(opts: MockEnvOptions = {}) {
  const {
    permission = "granted",
    fetchOk = true,
    subscribeRejects = false,
  } = opts;
  const subscribe = vi.fn(() =>
    subscribeRejects
      ? Promise.reject(new Error("subscribe failed"))
      : Promise.resolve(fakeSubscription()),
  );
  const registration = { pushManager: { subscribe } };
  const register = vi.fn().mockResolvedValue(registration);
  const requestPermission = vi.fn().mockResolvedValue(permission);
  const fetchMock = vi.fn().mockResolvedValue({ ok: fetchOk });

  Object.defineProperty(navigator, "serviceWorker", {
    value: { register, ready: Promise.resolve(registration) },
    configurable: true,
  });
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", { requestPermission });
  vi.stubGlobal("fetch", fetchMock);
  return { register, subscribe, requestPermission, fetchMock };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", VAPID_KEY);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  if ("serviceWorker" in navigator) {
    Reflect.deleteProperty(navigator, "serviceWorker");
  }
});

describe("Dado o urlBase64ToUint8Array", () => {
  it("Deve decodificar base64url para os bytes correspondentes", () => {
    expect(Array.from(urlBase64ToUint8Array("AQID"))).toEqual([1, 2, 3]);
  });

  it("Deve aceitar o alfabeto base64url (- e _) sem padding", () => {
    // "-_8" base64url == "+/8" base64 == bytes [251, 255]
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });
});

describe("Dado o toSubscribePayload", () => {
  it("Deve achatar a inscrição do navegador no payload da API", () => {
    expect(toSubscribePayload(fakeSubscription())).toEqual({
      endpoint: "https://push.example.com/e",
      p256dh: "pk",
      auth: "ak",
    });
  });
});

describe("Dado o isPushSupported", () => {
  it("Deve ser false quando o navegador não tem o stack de push", () => {
    expect(isPushSupported()).toBe(false);
  });

  it("Deve ser true quando serviceWorker, PushManager e Notification existem", () => {
    mockSupportedBrowser();
    expect(isPushSupported()).toBe(true);
  });
});

describe("Dado o enablePushNotifications", () => {
  it("Deve retornar 'unsupported' quando o navegador não suporta push", async () => {
    expect(await enablePushNotifications()).toEqual({ status: "unsupported" });
  });

  it("Deve retornar 'error' quando a chave VAPID pública não está definida", async () => {
    mockSupportedBrowser();
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    expect(await enablePushNotifications()).toEqual({ status: "error" });
  });

  it("Deve retornar 'denied' quando a permissão não é concedida", async () => {
    mockSupportedBrowser({ permission: "denied" });
    expect(await enablePushNotifications()).toEqual({ status: "denied" });
  });

  it("Deve assinar e persistir, retornando 'subscribed' no caminho feliz", async () => {
    // Arrange
    const { register, subscribe, fetchMock } = mockSupportedBrowser();

    // Act
    const result = await enablePushNotifications();

    // Assert
    expect(result).toEqual({ status: "subscribed" });
    expect(register).toHaveBeenCalledWith("/sw.js");
    expect(subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/push/subscribe",
      expect.objectContaining({ method: "POST" }),
    );
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sentBody).toEqual({
      endpoint: "https://push.example.com/e",
      p256dh: "pk",
      auth: "ak",
    });
  });

  it("Deve retornar 'error' quando o POST de inscrição falha", async () => {
    mockSupportedBrowser({ fetchOk: false });
    expect(await enablePushNotifications()).toEqual({ status: "error" });
  });

  it("Deve retornar 'error' quando o subscribe lança", async () => {
    mockSupportedBrowser({ subscribeRejects: true });
    expect(await enablePushNotifications()).toEqual({ status: "error" });
  });
});
