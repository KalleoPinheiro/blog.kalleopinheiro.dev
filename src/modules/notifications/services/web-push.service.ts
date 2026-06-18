import webpush, { WebPushError } from "web-push";
import type { PushSubscription } from "@/modules/curation/domain/curation.types";
import { logger } from "@/modules/shared/logging/logger";

/** A one-tap action button rendered on the notification (Phase E). */
export interface PushAction {
  /** Matches `event.action` in the service worker (e.g. "approve"). */
  readonly action: string;
  /** Button label shown to the admin. */
  readonly title: string;
}

/** The notification body delivered to the service worker (spec §5.3). */
export interface PushPayload {
  readonly title: string;
  readonly body: string;
  readonly url?: string;
  /**
   * Actionable-notification metadata (Phase E). `kind`/`id` identify the entity
   * an action button operates on; `actions` are the buttons to render. The
   * service worker POSTs `{ kind, id, action }` back when a button is tapped.
   */
  readonly kind?: "proposal" | "draft";
  readonly id?: string;
  readonly actions?: ReadonlyArray<PushAction>;
}

/**
 * Outcome of a single push send:
 * - `sent`: the push service accepted the message.
 * - `gone`: the subscription is expired/unknown (404/410) — the caller should
 *   delete it so it is not retried.
 * - `error`: a transient failure (or push is not configured) — safe to ignore
 *   under the best-effort discipline (G6); never reverts the originating action.
 */
export type SendPushOutcome = { readonly status: "sent" | "gone" | "error" };

interface VapidConfig {
  readonly subject: string;
  readonly publicKey: string;
  readonly privateKey: string;
}

/** Reads VAPID config from env; `null` when any required piece is missing. */
function readVapidConfig(): VapidConfig | null {
  const subject = process.env.VAPID_SUBJECT?.trim();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!subject || !publicKey || !privateKey) {
    return null;
  }
  return { subject, publicKey, privateKey };
}

/** Whether the VAPID keys are present — lets callers skip a no-op fan-out. */
export function isPushConfigured(): boolean {
  return readVapidConfig() !== null;
}

/**
 * Sends one Web Push message to a subscription (in-process, VAPID). Never
 * throws: failures are mapped to a {@link SendPushOutcome} so the best-effort
 * notify layer (G6) can react (delete a `gone` subscription) without try/catch.
 */
export async function sendPush(
  subscription: PushSubscription,
  payload: PushPayload,
): Promise<SendPushOutcome> {
  const vapid = readVapidConfig();
  if (!vapid) {
    return { status: "error" };
  }
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
    );
    return { status: "sent" };
  } catch (error) {
    if (
      error instanceof WebPushError &&
      (error.statusCode === 404 || error.statusCode === 410)
    ) {
      return { status: "gone" };
    }
    // Log the transient failure for observability (Phase F). The endpoint holds
    // a per-device secret, so we record only the push service's status code.
    logger.warn(
      {
        scope: "push-delivery",
        statusCode:
          error instanceof WebPushError ? error.statusCode : undefined,
      },
      "push send failed",
    );
    return { status: "error" };
  }
}
