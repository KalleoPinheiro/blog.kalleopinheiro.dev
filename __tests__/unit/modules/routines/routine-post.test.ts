// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  type RoutinePostConfig,
  runRoutinePost,
} from "@/modules/routines/api/routine-post";
import { getIdempotencyStore } from "@/modules/shared/idempotency/idempotency.store";
import { computeRequestFingerprint } from "@/modules/shared/idempotency/request-fingerprint";
import { truncateAllTables } from "../../../setup/test-db";

const KEY = "a-very-long-random-routines-key-0123456789";
const ROUTE = "/api/routines/_test";
const IDEMPOTENCY_KEY = "11111111-1111-1111-1111-111111111111";

const config: RoutinePostConfig<{ x: number }> = {
  route: ROUTE,
  schema: z.object({ x: z.number() }),
  handle: async () => ({
    status: 201,
    body: { success: true, data: { ok: true } },
  }),
};

function makeRequest(opts: {
  auth?: string;
  idempotencyKey?: string;
  body?: unknown;
  rawBody?: string;
}): Request {
  const headers: Record<string, string> = {};
  if (opts.auth !== undefined) {
    headers.authorization = opts.auth;
  }
  if (opts.idempotencyKey !== undefined) {
    headers["idempotency-key"] = opts.idempotencyKey;
  }
  const init: RequestInit = { method: "POST", headers };
  if (opts.rawBody !== undefined) {
    init.body = opts.rawBody;
  } else if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body);
  }
  return new Request(`https://blog.dev${ROUTE}`, init);
}

function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
  return makeRequest({
    auth: `Bearer ${KEY}`,
    idempotencyKey: IDEMPOTENCY_KEY,
    body: { x: 1 },
    ...overrides,
  });
}

describe("Dado o runRoutinePost", () => {
  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    await truncateAllTables();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    expect((await runRoutinePost(authed({ auth: "x" }), config)).status).toBe(
      401,
    );
  });

  it("Deve responder 400 quando falta o header Idempotency-Key", async () => {
    expect(
      (await runRoutinePost(authed({ idempotencyKey: undefined }), config))
        .status,
    ).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    expect(
      (await runRoutinePost(authed({ rawBody: "{nope" }), config)).status,
    ).toBe(400);
  });

  it("Deve responder 400 quando o payload falha na validação", async () => {
    expect(
      (await runRoutinePost(authed({ body: { x: "nan" } }), config)).status,
    ).toBe(400);
  });

  it("Deve executar o handler e retornar o status/corpo armazenados", async () => {
    // Act
    const response = await runRoutinePost(authed(), config);
    const json = await response.json();

    // Assert
    expect(response.status).toBe(201);
    expect(json).toEqual({ success: true, data: { ok: true } });
  });

  it("Deve responder 409 (in_progress) quando há reserva pendente com o mesmo fingerprint", async () => {
    // Arrange: reserva pendente (sem response) com fingerprint correspondente
    const fingerprint = computeRequestFingerprint({
      method: "POST",
      route: ROUTE,
      payload: { x: 1 },
      authScope: "routine",
    });
    await getIdempotencyStore().reserve(IDEMPOTENCY_KEY, fingerprint);

    // Act + Assert
    expect((await runRoutinePost(authed(), config)).status).toBe(409);
  });

  it("Deve responder 409 (conflito) quando a chave foi usada com outro fingerprint", async () => {
    // Arrange: registro existente com fingerprint diferente
    await getIdempotencyStore().reserve(IDEMPOTENCY_KEY, "outro-fingerprint");
    await getIdempotencyStore().finalize(IDEMPOTENCY_KEY, {
      status: 201,
      body: {},
    });

    // Act + Assert
    expect((await runRoutinePost(authed(), config)).status).toBe(409);
  });
});
