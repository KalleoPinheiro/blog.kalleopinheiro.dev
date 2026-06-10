/**
 * Client-side Web Push enrollment (spec §5.3). Browser-only — invoked from a
 * user gesture in the admin UI. The pure helpers are unit-tested directly; the
 * orchestrator never throws and returns a discriminated status the UI maps to a
 * message.
 */

/** Decodes a base64url VAPID key into the Uint8Array `applicationServerKey` wants. */
export function urlBase64ToUint8Array(
  base64String: string,
): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

/** The flat payload accepted by POST /api/push/subscribe. */
export interface SubscribePayload {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** Flattens a browser PushSubscription into the subscribe payload. */
export function toSubscribePayload(
  subscription: PushSubscription,
): SubscribePayload {
  const json = subscription.toJSON();
  return {
    endpoint: json.endpoint ?? "",
    p256dh: json.keys?.p256dh ?? "",
    auth: json.keys?.auth ?? "",
  };
}

/** Whether this browser supports the Web Push stack. */
export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** Discriminated outcome of an enrollment attempt; the UI maps it to a message. */
export type EnablePushResult = {
  readonly status: "subscribed" | "unsupported" | "denied" | "error";
};

/**
 * Registers the service worker, requests notification permission, subscribes to
 * push with the public VAPID key, and persists the subscription server-side.
 * Never throws — any failure collapses to `{ status: "error" }`.
 */
export async function enablePushNotifications(): Promise<EnablePushResult> {
  if (!isPushSupported()) {
    return { status: "unsupported" };
  }
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) {
    return { status: "error" };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { status: "denied" };
    }
    await navigator.serviceWorker.register("/sw.js");
    // Wait for an *active* service worker before subscribing — registration can
    // resolve while the worker is still installing, which would race subscribe.
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toSubscribePayload(subscription)),
    });
    return response.ok ? { status: "subscribed" } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}
