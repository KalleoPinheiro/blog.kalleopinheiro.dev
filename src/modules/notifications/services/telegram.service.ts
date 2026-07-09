import { logger } from "@/modules/shared/logging/logger";
import type { PushPayload } from "./web-push.service";

/**
 * Outcome of a single Telegram send:
 * - `sent`: the Bot API accepted the message.
 * - `error`: a failure (or Telegram is not configured) — safe to ignore under
 *   the best-effort discipline (G6); never reverts the originating action.
 */
export type SendTelegramOutcome = { readonly status: "sent" | "error" };

/** Cap on the Bot API request so a stalled Telegram never blocks the caller. */
const TELEGRAM_TIMEOUT_MS = 5000;

interface TelegramConfig {
  readonly botToken: string;
  readonly chatId: string;
}

/** Reads Telegram config from env; `null` when any required piece is missing. */
function readTelegramConfig(): TelegramConfig | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!botToken || !chatId) {
    return null;
  }
  return { botToken, chatId };
}

/** Whether the Telegram bot is configured — lets callers skip a no-op send. */
export function isTelegramConfigured(): boolean {
  return readTelegramConfig() !== null;
}

/** Public site origin (no trailing slash) from `SITE_URL`, or `null` when unset. */
export function siteOrigin(): string | null {
  const raw = process.env.SITE_URL?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
}

/**
 * Renders the payload as plain text. A relative deep-link is absolutized via
 * `SITE_URL` so the admin can tap through; without `SITE_URL` the path is
 * dropped rather than sharing an unusable localhost link.
 */
function buildMessage(payload: PushPayload): string {
  const lines = [payload.title, payload.body];
  if (payload.url) {
    const origin = siteOrigin();
    if (payload.url.startsWith("/")) {
      if (origin) {
        lines.push(`${origin}${payload.url}`);
      }
    } else {
      lines.push(payload.url);
    }
  }
  return lines.join("\n");
}

/**
 * Sends one plain-text message to the admin's Telegram chat via the Bot API
 * (spec 008 §3). Never throws: a missing config, non-ok response, network
 * failure, or timeout is mapped to a {@link SendTelegramOutcome} so the
 * best-effort notify layer (G6) stays simple. The request is bounded by
 * {@link TELEGRAM_TIMEOUT_MS} so a stalled Telegram fails fast instead of
 * blocking the caller.
 */
export async function sendTelegramMessage(
  text: string,
): Promise<SendTelegramOutcome> {
  const config = readTelegramConfig();
  if (!config) {
    return { status: "error" };
  }
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${config.botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: config.chatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      logger.warn(
        { scope: "telegram-delivery", statusCode: response.status },
        "telegram send failed",
      );
      return { status: "error" };
    }
    return { status: "sent" };
  } catch {
    logger.warn({ scope: "telegram-delivery" }, "telegram send threw");
    return { status: "error" };
  }
}

/**
 * Renders a push payload as text and delivers it via
 * {@link sendTelegramMessage}. Used as the fallback when Web Push delivers
 * nothing; shares the never-throw discipline (G6).
 */
export async function sendTelegram(
  payload: PushPayload,
): Promise<SendTelegramOutcome> {
  return sendTelegramMessage(buildMessage(payload));
}
