import { z } from "zod";

/**
 * A one-tap action invoked from a Web Push notification (gaps-and-roadmap
 * Phase E). The service worker POSTs this to `/api/curation/notifications/action`
 * when the admin taps an action button on a "new proposal/draft" notification.
 *
 * `kind` selects the entity (proposal/draft) and `action` the transition.
 * Only the note-free transitions are exposed here — revision/edit requests need
 * free text and stay in the admin UI, not on a notification button.
 */
export const notificationActionSchema = z.object({
  kind: z.enum(["proposal", "draft"]),
  id: z.uuid(),
  action: z.enum(["approve", "reject"]),
});

export type NotificationActionInput = z.infer<typeof notificationActionSchema>;
