import { and, eq } from "drizzle-orm";
import type {
  CreatePushSubscriptionInput,
  PushSubscription,
} from "@/modules/curation/domain/curation.types";
import { type Database, getDb } from "@/modules/shared/database/client";
import { resolveDbMode } from "@/modules/shared/database/db-mode";
import { getDatabase } from "@/modules/shared/database/in-memory-database";
import {
  type PushSubscriptionRow,
  pushSubscriptions,
} from "@/modules/shared/database/schema/push-subscriptions";
import { logMissingTimestamp } from "@/modules/shared/database/timestamp-fallback";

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

/** In-memory adapter (explicit test mode only). */
export class InMemoryPushSubscriptionRepository
  implements PushSubscriptionRepository
{
  constructor(private readonly store: Map<string, PushSubscription>) {}

  async register(
    input: CreatePushSubscriptionInput,
  ): Promise<PushSubscription> {
    const now = new Date().toISOString();
    const existing = Array.from(this.store.values()).find(
      (subscription) => subscription.endpoint === input.endpoint,
    );
    if (existing) {
      const updated: PushSubscription = {
        ...existing,
        userId: input.userId,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent: input.userAgent,
        updatedAt: now,
      };
      this.store.set(existing.id, updated);
      return updated;
    }
    const subscription: PushSubscription = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(subscription.id, subscription);
    return subscription;
  }

  async findByUserId(userId: string): Promise<PushSubscription[]> {
    return Array.from(this.store.values()).filter(
      (subscription) => subscription.userId === userId,
    );
  }

  async removeByEndpoint(endpoint: string): Promise<boolean> {
    for (const [id, subscription] of this.store) {
      if (subscription.endpoint === endpoint) {
        return this.store.delete(id);
      }
    }
    return false;
  }

  async removeByEndpointForUser(
    endpoint: string,
    userId: string,
  ): Promise<boolean> {
    for (const [id, subscription] of this.store) {
      if (
        subscription.endpoint === endpoint &&
        subscription.userId === userId
      ) {
        return this.store.delete(id);
      }
    }
    return false;
  }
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
    createdAt:
      row.createdAt?.toISOString() ??
      logMissingTimestamp("PushSubscription", row.id, "createdAt"),
    updatedAt:
      row.updatedAt?.toISOString() ??
      logMissingTimestamp("PushSubscription", row.id, "updatedAt"),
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
 * Returns the PushSubscription repository for the active persistence mode (no
 * silent fallback): Postgres when configured, in-memory only in test mode.
 */
export function getPushSubscriptionRepository(): PushSubscriptionRepository {
  if (resolveDbMode() === "postgres") {
    return new PostgresPushSubscriptionRepository(getDb());
  }
  return new InMemoryPushSubscriptionRepository(
    getDatabase().pushSubscriptions,
  );
}
