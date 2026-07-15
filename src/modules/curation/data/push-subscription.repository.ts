import { and, eq } from "drizzle-orm";
import type {
  CreatePushSubscriptionInput,
  PushSubscription,
} from "@/modules/curation/domain/curation.types";
import { type Database, getDb } from "@/modules/shared/database/client";
import {
  type PushSubscriptionRow,
  pushSubscriptions,
} from "@/modules/shared/database/schema/push-subscriptions";

/**
 * Persistence contract for PushSubscriptions (spec §1.4). `register` upserts on
 * the unique `endpoint` so re-registration rotates the keys/userAgent instead
 * of creating duplicates; `findByUserId` feeds the push sender; `removeByEndpoint`
 * backs unsubscribe.
 */
export interface PushSubscriptionRepository {
  register(input: CreatePushSubscriptionInput): Promise<PushSubscription>;
  findByUserId(userId: string): Promise<PushSubscription[]>;
  removeByEndpoint(endpoint: string): Promise<boolean>;
  /**
   * Unsubscribe scoped to an owner: removes the endpoint only when it belongs to
   * `userId`. Use this on the public unsubscribe route so a caller cannot delete
   * another user's subscription by guessing its endpoint (IDOR). The unscoped
   * `removeByEndpoint` stays for the internal `gone`-pruning path, which already
   * operates on the owner's own subscriptions.
   */
  removeByEndpointForUser(endpoint: string, userId: string): Promise<boolean>;
}

/** Maps a persisted row to the domain entity (timestamps → ISO). */
export function toPushSubscriptionEntity(
  row: PushSubscriptionRow,
): PushSubscription {
  return {
    id: row.id,
    userId: row.userId,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    userAgent: row.userAgent,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Postgres adapter backed by Drizzle. */
export class PostgresPushSubscriptionRepository
  implements PushSubscriptionRepository
{
  constructor(private readonly db: Database) {}

  async register(
    input: CreatePushSubscriptionInput,
  ): Promise<PushSubscription> {
    const rows = await this.db
      .insert(pushSubscriptions)
      .values({
        userId: input.userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent: input.userAgent,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          userId: input.userId,
          p256dh: input.p256dh,
          auth: input.auth,
          userAgent: input.userAgent,
          updatedAt: new Date(),
        },
      })
      .returning();
    return toPushSubscriptionEntity(rows[0]);
  }

  async findByUserId(userId: string): Promise<PushSubscription[]> {
    const rows = await this.db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, userId));
    return rows.map(toPushSubscriptionEntity);
  }

  async removeByEndpoint(endpoint: string): Promise<boolean> {
    const rows = await this.db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.endpoint, endpoint))
      .returning({ id: pushSubscriptions.id });
    return rows.length > 0;
  }

  async removeByEndpointForUser(
    endpoint: string,
    userId: string,
  ): Promise<boolean> {
    const rows = await this.db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.endpoint, endpoint),
          eq(pushSubscriptions.userId, userId),
        ),
      )
      .returning({ id: pushSubscriptions.id });
    return rows.length > 0;
  }
}

/**
 * Returns the PushSubscription repository (Postgres, the only adapter — spec
 * §7).
 */
export function getPushSubscriptionRepository(): PushSubscriptionRepository {
  return new PostgresPushSubscriptionRepository(getDb());
}
