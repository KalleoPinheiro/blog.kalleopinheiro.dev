import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PushPayload } from "@/modules/notifications/services/web-push.service";

const BOT_TOKEN = "123:abc";
const CHAT_ID = "999";

const ENV_KEYS = [
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "SITE_URL",
] as const;
const savedEnv: Record<string, string | undefined> = {};

function setEnv(
  values: Partial<Record<(typeof ENV_KEYS)[number], string>>,
): void {
  for (const key of ENV_KEYS) {
    const value = values[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

const payload: PushPayload = {
  title: "Nova proposta",
  body: "Título",
  url: "/admin/curation/proposals/x",
};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
  }
  vi.resetModules();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
  vi.unstubAllGlobals();
});

async function importService() {
  return import("@/modules/notifications/services/telegram.service");
}

describe("Dado o isTelegramConfigured", () => {
  it("Deve retornar true quando bot token e chat id estão presentes", async () => {
    // Arrange
    setEnv({ TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_CHAT_ID: CHAT_ID });
    const { isTelegramConfigured } = await importService();

    // Act
    const configured = isTelegramConfigured();

    // Assert
    expect(configured).toBe(true);
  });

  it("Deve retornar false quando falta o chat id", async () => {
    // Arrange
    setEnv({ TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_CHAT_ID: undefined });
    const { isTelegramConfigured } = await importService();

    // Act
    const configured = isTelegramConfigured();

    // Assert
    expect(configured).toBe(false);
  });
});

describe("Dado o sendTelegramMessage (spec 008 §3)", () => {
  it("Deve enviar o texto informado sem transformação", async () => {
    // Arrange
    setEnv({ TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_CHAT_ID: CHAT_ID });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegramMessage } = await importService();
    const text = "Temas de hoje (2):\n\n1. Um título\nFonte: https://a.dev/x";

    // Act
    const outcome = await sendTelegramMessage(text);

    // Assert
    expect(outcome.status).toBe("sent");
    const [, init] = fetchMock.mock.calls[0];
    const sentBody = JSON.parse((init as RequestInit).body as string);
    expect(sentBody.text).toBe(text);
    expect(sentBody.chat_id).toBe(CHAT_ID);
  });

  it("Deve retornar error sem chamar fetch quando não está configurado", async () => {
    // Arrange
    setEnv({});
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegramMessage } = await importService();

    // Act
    const outcome = await sendTelegramMessage("qualquer texto");

    // Assert
    expect(outcome.status).toBe("error");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Dado o siteOrigin", () => {
  it("Deve retornar a origem sem barra final quando SITE_URL está definido", async () => {
    // Arrange
    setEnv({ SITE_URL: "https://blog.example.com/" });
    const { siteOrigin } = await importService();

    // Act / Assert
    expect(siteOrigin()).toBe("https://blog.example.com");
  });

  it("Deve retornar null quando SITE_URL não está definido", async () => {
    // Arrange
    setEnv({});
    const { siteOrigin } = await importService();

    // Act / Assert
    expect(siteOrigin()).toBeNull();
  });
});

describe("Dado o sendTelegram", () => {
  it("Deve retornar error sem chamar fetch quando não está configurado", async () => {
    // Arrange
    setEnv({});
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegram } = await importService();

    // Act
    const outcome = await sendTelegram(payload);

    // Assert
    expect(outcome.status).toBe("error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Deve enviar a mensagem ao endpoint do bot e retornar sent quando a resposta é ok", async () => {
    // Arrange
    setEnv({
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      TELEGRAM_CHAT_ID: CHAT_ID,
      SITE_URL: "https://blog.example.com",
    });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegram } = await importService();

    // Act
    const outcome = await sendTelegram(payload);

    // Assert
    expect(outcome.status).toBe("sent");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`);
    const sentBody = JSON.parse((init as RequestInit).body as string);
    expect(sentBody.chat_id).toBe(CHAT_ID);
    expect(sentBody.text).toContain("Nova proposta");
    expect(sentBody.text).toContain("Título");
    expect(sentBody.text).toContain(
      "https://blog.example.com/admin/curation/proposals/x",
    );
  });

  it("Deve retornar error quando a API responde com status não-ok", async () => {
    // Arrange
    setEnv({ TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_CHAT_ID: CHAT_ID });
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 400 });
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegram } = await importService();

    // Act
    const outcome = await sendTelegram(payload);

    // Assert
    expect(outcome.status).toBe("error");
  });

  it("Deve passar um signal de timeout ao fetch", async () => {
    // Arrange
    setEnv({ TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_CHAT_ID: CHAT_ID });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegram } = await importService();

    // Act
    await sendTelegram(payload);

    // Assert
    const [, init] = fetchMock.mock.calls[0];
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it("Deve retornar error (sem lançar) quando o fetch rejeita", async () => {
    // Arrange
    setEnv({ TELEGRAM_BOT_TOKEN: BOT_TOKEN, TELEGRAM_CHAT_ID: CHAT_ID });
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);
    const { sendTelegram } = await importService();

    // Act + Assert
    await expect(sendTelegram(payload)).resolves.toEqual({ status: "error" });
  });
});
