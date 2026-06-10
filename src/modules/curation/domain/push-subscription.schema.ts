import { z } from "zod";

/** Editable push-subscription fields registered by the client (spec §1.4). */
export const pushSubscriptionContentSchema = z.object({
  userId: z.uuid(),
  endpoint: z.url(),
  // The browser's ECDH public key and auth secret are base64url-encoded,
  // unpadded, per the Push API / RFC 8291 — reject anything else up front.
  p256dh: z.base64url().min(1),
  auth: z.base64url().min(1),
  userAgent: z.string().nullable(),
});

/** A fully persisted PushSubscription. `endpoint` is unique per user (upsert). */
export const pushSubscriptionSchema = pushSubscriptionContentSchema.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Payload accepted when registering/upserting a subscription. */
export const createPushSubscriptionSchema = pushSubscriptionContentSchema;

/**
 * Client payload to register a subscription. The browser sends only its push
 * endpoint and keys — the server supplies `userId` from the session (never the
 * client, for integrity) and `userAgent` from the request header.
 */
export const subscribePushSchema = pushSubscriptionContentSchema.omit({
  userId: true,
  userAgent: true,
});

/** Client payload to remove a subscription, addressed by its push endpoint. */
export const unsubscribePushSchema = z.object({ endpoint: z.url() });
