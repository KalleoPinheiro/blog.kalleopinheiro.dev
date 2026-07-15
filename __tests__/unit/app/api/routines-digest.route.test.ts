// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/notifications/services/notify", () => ({
  notifyDailyDigest: vi.fn().mockResolvedValue(undefined),
}));

import { POST } from "@/app/api/routines/digest/route";
import { notifyDailyDigest } from "@/modules/notifications/services/notify";
import { truncateAllTables } from "../../../setup/test-db";

const KEY = "a-very-long-random-routines-key-0123456789";

const VALID_BODY = {
  items: [
    {
      proposalId: "11111111-1111-4111-8111-111111111111",
      title: "IA na borda",
      sourceUrl: "https://a.dev/edge-ai",
    },
  ],
};

const notifyMock = vi.mocked(notifyDailyDigest);

function makeRequest(opts: {
  auth?: string;
  idempotencyKey?: string;
  body?: unknown;
}): Request {
  const headers: Record<string, string> = {};
  if (opts.auth !== undefined) {
    headers.authorization = opts.auth;
  }
  if (opts.idempotencyKey !== undefined) {
    headers["idempotency-key"] = opts.idempotencyKey;
  }
  const init: RequestInit = { method: "POST", headers };
  if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body);
  }
  return new Request("https://blog.dev/api/routines/digest", init);
}

function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
  return makeRequest({
    auth: `Bearer ${KEY}`,
    idempotencyKey: "11111111-1111-1111-1111-111111111111",
    body: VALID_BODY,
    ...overrides,
  });
}

describe("Dado o POST /api/routines/digest (spec 008 §3)", () => {
  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    notifyMock.mockClear();
    await truncateAllTables();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    // Arrange / Act
    const response = await POST(authed({ auth: "Bearer wrong" }));

    // Assert
    expect(response.status).toBe(401);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("Deve responder 400 quando falta o header Idempotency-Key", async () => {
    // Arrange / Act
    const response = await POST(authed({ idempotencyKey: undefined }));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o body não satisfaz o schema", async () => {
    // Arrange: sourceUrl inválida e lista vazia
    const invalid = { items: [] };

    // Act
    const response = await POST(authed({ body: invalid }));

    // Assert
    expect(response.status).toBe(400);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("Deve responder 202 e relatar o digest quando o body é válido", async () => {
    // Arrange / Act
    const response = await POST(authed());

    // Assert
    expect(response.status).toBe(202);
    const body = await response.json();
    expect(body).toEqual({ success: true, data: { accepted: 1 } });
    expect(notifyMock).toHaveBeenCalledWith(VALID_BODY.items);
  });

  it("Deve reproduzir a resposta (sem reenvio) quando a Idempotency-Key repete", async () => {
    // Arrange
    await POST(authed());
    notifyMock.mockClear();

    // Act: same key, same payload → replay, not a second Telegram send.
    const response = await POST(authed());

    // Assert
    expect(response.status).toBe(202);
    expect(notifyMock).not.toHaveBeenCalled();
  });
});
