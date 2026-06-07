import { z } from "zod";

/** Editable push-subscription fields registered by the client (spec §1.4). */
export const pushSubscriptionContentSchema = z.object({
  userId: z.uuid(),
  endpoint: z.url(),
  p256dh: z.string().min(1),
  auth: z.string().min(1),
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
