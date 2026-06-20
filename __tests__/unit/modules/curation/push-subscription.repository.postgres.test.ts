import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPushSubscriptionRepository,
  PostgresPushSubscriptionRepository,
  toPushSubscriptionEntity,
} from "@/modules/curation/data/push-subscription.repository";
import type { CreatePushSubscriptionInput } from "@/modules/curation/domain/curation.types";
import type { Database } from "@/modules/shared/database/client";
import {
  type PushSubscriptionRow,
  pushSubscriptions,
} from "@/modules/shared/database/schema/push-subscriptions";

vi.mock("@/modules/shared/database/client", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("drizzle-orm", async (importActual) => {
  const actual = await importActual<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn(actual.eq) };
});

const USER_ID = "11111111-1111-4111-8111-111111111111";

const row: PushSubscriptionRow = {
  id: "3f0b8c9a-1d2e-4f5a-9b6c-7d8e9f0a1b2c",
  userId: USER_ID,
  endpoint: "https://push.example.com/abc",
  p256dh: "key",
  auth: "secret",
  userAgent: null,
  createdAt: new Date("2026-05-12T10:00:00.000Z"),
  updatedAt: new Date("2026-05-12T11:00:00.000Z"),
};

const input: CreatePushSubscriptionInput = {
  userId: USER_ID,
  endpoint: "https://push.example.com/abc",
  p256dh: "key",
  auth: "secret",
  userAgent: "Firefox",
};

interface Calls {
  fromTable?: unknown;
  insertTable?: unknown;
  conflict?: { target?: unknown; set?: Record<string, unknown> };
  deleteTable?: unknown;
}

function spyDb(rows: PushSubscriptionRow[]): { db: Database; calls: Calls } {
  const calls: Calls = {};
  const db = {
    select: () => ({
      from: (table: unknown) => {
        calls.fromTable = table;
        return { where: () => Promise.resolve(rows) };
      },
    }),
    insert: (table: unknown) => {
      calls.insertTable = table;
      return {
        values: () => ({
          onConflictDoUpdate: (cfg: {
            target?: unknown;
            set?: Record<string, unknown>;
          }) => {
            calls.conflict = cfg;
            return { returning: () => Promise.resolve(rows) };
          },
        }),
      };
    },
    delete: (table: unknown) => {
      calls.deleteTable = table;
      return { where: () => ({ returning: () => Promise.resolve(rows) }) };
    },
  } as unknown as Database;
  return { db, calls };
}

afterEach(() => {
  vi.mocked(eq).mockClear();
});

describe("Dado o toPushSubscriptionEntity", () => {
  it("Deve converter timestamps em ISO quando a linha vem do banco", () => {
    expect(toPushSubscriptionEntity(row)).toEqual({
      id: row.id,
      userId: USER_ID,
      endpoint: row.endpoint,
      p256dh: "key",
      auth: "secret",
      userAgent: null,
      createdAt: "2026-05-12T10:00:00.000Z",
      updatedAt: "2026-05-12T11:00:00.000Z",
    });
  });
});

describe("Dado o PostgresPushSubscriptionRepository", () => {
  it("Deve fazer upsert no endpoint atualizando as chaves", async () => {
    const { db, calls } = spyDb([row]);
    await new PostgresPushSubscriptionRepository(db).register(input);
    expect(calls.insertTable).toBe(pushSubscriptions);
    expect(calls.conflict?.target).toBe(pushSubscriptions.endpoint);
    expect(calls.conflict?.set?.p256dh).toBe("key");
    expect(calls.conflict?.set?.updatedAt).toBeInstanceOf(Date);
  });

  it("Deve listar por userId filtrando push_subscriptions.user_id", async () => {
    const { db, calls } = spyDb([row]);
    const list = await new PostgresPushSubscriptionRepository(db).findByUserId(
      USER_ID,
    );
    expect(calls.fromTable).toBe(pushSubscriptions);
    expect(eq).toHaveBeenCalledWith(pushSubscriptions.userId, USER_ID);
    expect(list).toHaveLength(1);
  });

  it("Deve remover pelo endpoint retornando true quando havia registro", async () => {
    const { db, calls } = spyDb([row]);
    const removed = await new PostgresPushSubscriptionRepository(
      db,
    ).removeByEndpoint(row.endpoint);
    expect(calls.deleteTable).toBe(pushSubscriptions);
    expect(eq).toHaveBeenCalledWith(pushSubscriptions.endpoint, row.endpoint);
    expect(removed).toBe(true);
  });

  it("Deve retornar false ao remover endpoint inexistente (0 linhas)", async () => {
    const { db } = spyDb([]);
    expect(
      await new PostgresPushSubscriptionRepository(db).removeByEndpoint("x"),
    ).toBe(false);
  });

  it("Deve escopar a remoção ao endpoint e ao user_id (anti-IDOR)", async () => {
    const { db, calls } = spyDb([row]);
    const removed = await new PostgresPushSubscriptionRepository(
      db,
    ).removeByEndpointForUser(row.endpoint, USER_ID);
    expect(calls.deleteTable).toBe(pushSubscriptions);
    expect(eq).toHaveBeenCalledWith(pushSubscriptions.endpoint, row.endpoint);
    expect(eq).toHaveBeenCalledWith(pushSubscriptions.userId, USER_ID);
    expect(removed).toBe(true);
  });
});

describe("Dado o getPushSubscriptionRepository com DATABASE_URL definida", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve retornar o adapter Postgres (sem fallback in-memory)", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost/blog");
    expect(getPushSubscriptionRepository()).toBeInstanceOf(
      PostgresPushSubscriptionRepository,
    );
  });
});
