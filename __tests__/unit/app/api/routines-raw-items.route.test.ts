// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/routines/raw-items/route";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { truncateAllTables } from "../../../setup/test-db";

const KEY = "a-very-long-random-routines-key-0123456789";

const validBody = {
  sourceType: "rss",
  sourceUrl: "https://example.com/article",
  title: "Um artigo",
  summary: null,
  publishedAt: null,
  tags: ["react"],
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
  return new Request("https://blog.dev/api/routines/raw-items", init);
}

function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
  return makeRequest({
    auth: `Bearer ${KEY}`,
    idempotencyKey: "11111111-1111-1111-1111-111111111111",
    body: validBody,
    ...overrides,
  });
}

describe("Dado o POST /api/routines/raw-items", () => {
  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    await truncateAllTables();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    // Act
    const response = await POST(authed({ auth: "Bearer wrong" }));

    // Assert
    expect(response.status).toBe(401);
  });

  it("Deve responder 400 quando falta o header Idempotency-Key", async () => {
    // Act
    const response = await POST(authed({ idempotencyKey: undefined }));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    // Act
    const response = await POST(authed({ rawBody: "{not json" }));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o payload falha na validação", async () => {
    // Act
    const response = await POST(authed({ body: { sourceType: "rss" } }));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve criar, auto-enfileirar e responder 201 na primeira ingestão", async () => {
    // Act
    const response = await POST(authed());
    const json = await response.json();

    // Assert: the item is created and auto-queued (new → queued) for Ideate.
    expect(response.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.data.status).toBe("queued");
    expect(json.data.sourceUrl).toBe("https://example.com/article");
  });

  it("Deve repetir a resposta original quando a mesma chave reentrega", async () => {
    // Arrange
    const created = await (await POST(authed())).json();

    // Act: mesma chave + mesmo payload
    const replay = await POST(authed());
    const json = await replay.json();

    // Assert
    expect(replay.status).toBe(201);
    expect(json.data.id).toBe(created.data.id);
    expect(await getRawItemRepository().findAll()).toHaveLength(1);
  });

  it("Deve deduplicar (200) quando outra chave traz o mesmo sourceUrl", async () => {
    // Arrange
    await POST(authed());

    // Act: chave diferente, mesmo sourceUrl canônico
    const response = await POST(
      authed({ idempotencyKey: "22222222-2222-2222-2222-222222222222" }),
    );
    const json = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(json.data).toEqual({ deduplicated: true });
    expect(await getRawItemRepository().findAll()).toHaveLength(1);
  });

  it("Deve repetir (não 409) quando a mesma chave traz um sourceUrl canonicamente igual", async () => {
    // Arrange: primeira ingestão
    const created = await (await POST(authed())).json();

    // Act: mesma chave, sourceUrl só com diferenças cosméticas (tracking/case)
    const response = await POST(
      authed({
        body: {
          ...validBody,
          sourceUrl: "https://Example.com/article?utm_source=news",
        },
      }),
    );
    const json = await response.json();

    // Assert: o fingerprint canônico bate → replay da resposta original
    expect(response.status).toBe(201);
    expect(json.data.id).toBe(created.data.id);
  });

  it("Deve responder 409 quando a mesma chave traz um payload diferente", async () => {
    // Arrange
    await POST(authed());

    // Act: mesma chave, payload diferente
    const response = await POST(
      authed({ body: { ...validBody, title: "Outro título" } }),
    );

    // Assert
    expect(response.status).toBe(409);
  });

  it("Deve responder 400 quando o sourceUrl tem esquema não suportado", async () => {
    // Act
    const response = await POST(
      authed({ body: { ...validBody, sourceUrl: "ftp://example.com/x" } }),
    );

    // Assert
    expect(response.status).toBe(400);
  });
});
