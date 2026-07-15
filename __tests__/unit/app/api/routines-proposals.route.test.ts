// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/routines/proposals/route";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { getRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { truncateAllTables } from "../../../setup/test-db";

const KEY = "a-very-long-random-routines-key-0123456789";

function bodyFor(rawItemId: string | null) {
  return {
    rawItemId,
    title: "Uma proposta",
    angle: "Um ângulo",
    targetAudience: "Devs",
    outline: ["Introdução", "Desenvolvimento"],
  };
}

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
  return new Request("https://blog.dev/api/routines/proposals", init);
}

describe("Dado o POST /api/routines/proposals", () => {
  let queuedRawItemId: string;

  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    await truncateAllTables();
    const item = await getRawItemRepository().create({
      sourceType: "rss",
      sourceUrl: "https://example.com/origin",
      title: "Origem",
      summary: null,
      publishedAt: null,
      tags: [],
    });
    await getRawItemRepository().queue(item.id);
    queuedRawItemId = item.id;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
    return makeRequest({
      auth: `Bearer ${KEY}`,
      idempotencyKey: "11111111-1111-1111-1111-111111111111",
      body: bodyFor(queuedRawItemId),
      ...overrides,
    });
  }

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    expect((await POST(authed({ auth: "Bearer wrong" }))).status).toBe(401);
  });

  it("Deve responder 400 quando falta o header Idempotency-Key", async () => {
    expect((await POST(authed({ idempotencyKey: undefined }))).status).toBe(
      400,
    );
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    expect((await POST(authed({ rawBody: "{nope" }))).status).toBe(400);
  });

  it("Deve responder 400 quando o payload falha na validação", async () => {
    // outline com apenas 1 item viola o min(2)
    const response = await POST(
      authed({ body: { ...bodyFor(null), outline: ["só um"] } }),
    );
    expect(response.status).toBe(400);
  });

  it("Deve criar a proposta (201) e consumir o RawItem (queued→ideated)", async () => {
    // Act
    const response = await POST(authed());
    const json = await response.json();

    // Assert
    expect(response.status).toBe(201);
    expect(json.data.status).toBe("pending");
    expect(
      (await getRawItemRepository().findById(queuedRawItemId))?.status,
    ).toBe("ideated");
  });

  it("Deve repetir a resposta original quando a mesma chave reentrega", async () => {
    // Arrange
    const created = await (await POST(authed())).json();

    // Act
    const replay = await POST(authed());
    const json = await replay.json();

    // Assert
    expect(replay.status).toBe(201);
    expect(json.data.id).toBe(created.data.id);
    expect(await getProposalRepository().findAll()).toHaveLength(1);
  });

  it("Deve responder 409 quando o RawItem não está mais queued (já consumido)", async () => {
    // Arrange: primeira submissão consome o item (queued→ideated)
    await POST(authed());

    // Act: outra chave reutiliza o mesmo rawItemId já consumido
    const response = await POST(
      authed({ idempotencyKey: "22222222-2222-2222-2222-222222222222" }),
    );

    // Assert
    expect(response.status).toBe(409);
    expect(await getProposalRepository().findAll()).toHaveLength(1);
  });

  it("Deve responder 409 quando a mesma chave traz um payload diferente", async () => {
    // Arrange
    await POST(authed());

    // Act
    const response = await POST(
      authed({ body: { ...bodyFor(queuedRawItemId), title: "Outro" } }),
    );

    // Assert
    expect(response.status).toBe(409);
  });

  it("Deve criar a proposta manual (201) quando rawItemId é null", async () => {
    // Act
    const response = await POST(authed({ body: bodyFor(null) }));

    // Assert
    expect(response.status).toBe(201);
    expect(await getProposalRepository().findAll()).toHaveLength(1);
  });
});
