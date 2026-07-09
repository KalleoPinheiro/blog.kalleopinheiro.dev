import { describe, expect, it, vi } from "vitest";
import {
  createRoutinesClient,
  type DraftPayload,
  type ProposalPayload,
  type RawItemPayload,
  RoutinesApiError,
} from "../../../routines/lib/routines-client";

const PROPOSAL: ProposalPayload = {
  rawItemId: "11111111-1111-4111-8111-111111111111",
  title: "Um post",
  angle: "Um ângulo único",
  targetAudience: "Engenheiros",
  outline: ["Intro", "Conclusão"],
};

const DRAFT: DraftPayload = {
  proposalId: "22222222-2222-4222-8222-222222222222",
  title: "Um post completo",
  slug: "um-post-completo",
  content: "# Título\n\nCorpo do post.",
  excerpt: "Um resumo.",
  tags: ["ia"],
  category: "Engenharia",
  coverImagePrompt: null,
};

const PAYLOAD: RawItemPayload = {
  sourceType: "rss",
  sourceUrl: "https://example.com/post",
  title: "Um post",
  summary: "resumo",
  publishedAt: "2026-06-01T00:00:00.000Z",
  tags: ["ia"],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Dado o cliente HTTP das routines", () => {
  it("Deve enviar Bearer, Idempotency-Key e o payload quando ingere um item", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(201, { success: true, data: { id: "abc" } }),
      );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
      idempotencyKey: () => "fixed-key",
    });

    // Act
    const result = await client.ingestRawItem(PAYLOAD);

    // Assert
    expect(result.created).toBe(true);
    expect(result.deduplicated).toBe(false);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blog.dev/api/routines/raw-items");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      authorization: "Bearer secret-key",
      "idempotency-key": "fixed-key",
      "content-type": "application/json",
    });
    expect(JSON.parse(init.body as string)).toEqual(PAYLOAD);
  });

  it("Deve sinalizar deduplicated quando a resposta é 200 com flag", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, { success: true, data: { deduplicated: true } }),
      );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    const result = await client.ingestRawItem(PAYLOAD);

    // Assert
    expect(result.created).toBe(false);
    expect(result.deduplicated).toBe(true);
  });

  it("Deve lançar RoutinesApiError quando a resposta é 2xx inesperada", async () => {
    // Arrange: a 200 without the dedup flag is neither created nor dedup
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: {} }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.ingestRawItem(PAYLOAD)).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });

  it("Deve lançar RoutinesApiError quando a resposta é não-2xx", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(401, {
        success: false,
        error: { message: "Unauthorized" },
      }),
    );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "wrong",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.ingestRawItem(PAYLOAD)).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });

  it("Deve validar o payload localmente e lançar antes de chamar fetch", async () => {
    // Arrange
    const fetchMock = vi.fn();
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });
    const invalid = { ...PAYLOAD, sourceUrl: "not-a-url" } as RawItemPayload;

    // Act & Assert
    await expect(client.ingestRawItem(invalid)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Deve usar o fetch global quando nenhum é injetado", async () => {
    // Arrange
    const globalFetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonResponse(201, { success: true, data: { id: "z" } }),
      );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
    });

    // Act
    const result = await client.ingestRawItem(PAYLOAD);

    // Assert
    expect(result.created).toBe(true);
    expect(globalFetch).toHaveBeenCalledOnce();
    globalFetch.mockRestore();
  });
});

describe("Dado o listRawItems do cliente", () => {
  it("Deve enviar Bearer e o filtro de status e retornar o array de dados", async () => {
    // Arrange
    const items = [{ id: "a" }, { id: "b" }];
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: items }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    const result = await client.listRawItems("queued");

    // Assert
    expect(result).toEqual(items);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blog.dev/api/routines/raw-items?status=queued");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({ authorization: "Bearer secret-key" });
  });

  it("Deve omitir a query quando nenhum status é informado", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: [] }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    await client.listRawItems();

    // Assert
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://blog.dev/api/routines/raw-items",
    );
  });

  it("Deve lançar RoutinesApiError quando data não é um array", async () => {
    // Arrange: a malformed envelope must fail loud, not coerce to []
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: null }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.listRawItems("queued")).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });

  it("Deve lançar RoutinesApiError quando a resposta é não-2xx", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(401, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "wrong",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.listRawItems()).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });
});

describe("Dado o submitProposal do cliente", () => {
  it("Deve marcar created quando a resposta é 201", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(201, { success: true, data: { id: "prop-1" } }),
      );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
      idempotencyKey: () => "fixed-key",
    });

    // Act
    const result = await client.submitProposal(PROPOSAL);

    // Assert
    expect(result).toMatchObject({ created: true, conflict: false });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blog.dev/api/routines/proposals");
    expect(init.headers).toMatchObject({ "idempotency-key": "fixed-key" });
  });

  it("Deve marcar conflict (sem lançar) quando a resposta é 409", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(409, {
        success: false,
        error: { message: "Source RawItem is not queued" },
      }),
    );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    const result = await client.submitProposal(PROPOSAL);

    // Assert
    expect(result).toMatchObject({ created: false, conflict: true });
  });

  it("Deve validar o payload localmente e lançar antes de chamar fetch", async () => {
    // Arrange
    const fetchMock = vi.fn();
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });
    const invalid = { ...PROPOSAL, outline: ["only-one"] } as ProposalPayload;

    // Act & Assert
    await expect(client.submitProposal(invalid)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Deve lançar RoutinesApiError quando a resposta é outro não-2xx", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(500, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.submitProposal(PROPOSAL)).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });
});

describe("Dado o listProposals do cliente", () => {
  it("Deve enviar o filtro de status e retornar o array de dados", async () => {
    // Arrange
    const items = [{ id: "p1" }];
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: items }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    const result = await client.listProposals("approved");

    // Assert
    expect(result).toEqual(items);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://blog.dev/api/routines/proposals?status=approved",
    );
  });

  it("Deve lançar RoutinesApiError quando a resposta é não-2xx", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(500, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.listProposals("approved")).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });
});

describe("Dado o submitDraft do cliente", () => {
  it("Deve marcar created quando a resposta é 201", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(201, { success: true, data: { id: "draft-1" } }),
      );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
      idempotencyKey: () => "fixed-key",
    });

    // Act
    const result = await client.submitDraft(DRAFT);

    // Assert
    expect(result).toMatchObject({ created: true, conflict: false });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blog.dev/api/routines/drafts");
    expect(init.headers).toMatchObject({ "idempotency-key": "fixed-key" });
  });

  it("Deve marcar conflict (sem lançar) quando a resposta é 409", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(409, {
        success: false,
        error: { message: "Parent Proposal is not approved" },
      }),
    );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    const result = await client.submitDraft(DRAFT);

    // Assert
    expect(result).toMatchObject({ created: false, conflict: true });
  });

  it("Deve validar o payload localmente e lançar antes de chamar fetch", async () => {
    // Arrange
    const fetchMock = vi.fn();
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });
    const invalid = { ...DRAFT, slug: "Not Kebab" } as DraftPayload;

    // Act & Assert
    await expect(client.submitDraft(invalid)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Dado o reportRun do cliente", () => {
  it("Deve enviar Bearer, Idempotency-Key e o payload {routine,status} quando reporta uma execução", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { consecutiveFailures: 1, alerted: false },
      }),
    );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
      idempotencyKey: () => "fixed-key",
    });

    // Act
    await client.reportRun("ingest", "failed");

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blog.dev/api/routines/runs");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      authorization: "Bearer secret-key",
      "idempotency-key": "fixed-key",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      routine: "ingest",
      status: "failed",
    });
  });

  it("Deve lançar RoutinesApiError quando o report falha", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(500, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.reportRun("ideate", "ok")).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });
});

describe("Dado o getRawItem do cliente (spec 008 §5)", () => {
  const RAW_ITEM = {
    id: "11111111-1111-4111-8111-111111111111",
    sourceType: "rss",
    sourceUrl: "https://example.com/artigo",
    title: "Artigo",
    summary: null,
    publishedAt: null,
    tags: [],
    status: "ideated",
    createdAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-06-01T00:00:00.000Z",
  };

  it("Deve buscar o raw item por id com Bearer e retornar o data", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: RAW_ITEM }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act
    const item = await client.getRawItem(RAW_ITEM.id);

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://blog.dev/api/routines/raw-items/${RAW_ITEM.id}`);
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({
      authorization: "Bearer secret-key",
    });
    expect(item).toEqual(RAW_ITEM);
  });

  it("Deve retornar null quando o endpoint responde 404", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(404, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.getRawItem(RAW_ITEM.id)).resolves.toBeNull();
  });

  it("Deve lançar RoutinesApiError quando o endpoint falha", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(500, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.getRawItem(RAW_ITEM.id)).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });
});

describe("Dado o submitDigest do cliente (spec 008 §3)", () => {
  const DIGEST = {
    items: [
      {
        proposalId: "11111111-1111-4111-8111-111111111111",
        title: "IA na borda",
        sourceUrl: "https://a.dev/edge-ai",
      },
    ],
  };

  it("Deve enviar Bearer, Idempotency-Key e os itens ao endpoint do digest", async () => {
    // Arrange
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(202, {
        success: true,
        data: { accepted: 1 },
      }),
    );
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
      idempotencyKey: () => "fixed-key",
    });

    // Act
    await client.submitDigest(DIGEST);

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://blog.dev/api/routines/digest");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      authorization: "Bearer secret-key",
      "idempotency-key": "fixed-key",
    });
    expect(JSON.parse(init.body as string)).toEqual(DIGEST);
  });

  it("Deve rejeitar localmente (sem fetch) quando o payload é inválido", async () => {
    // Arrange
    const fetchMock = vi.fn();
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert: validate-before-fetch, como os demais submits.
    await expect(client.submitDigest({ items: [] })).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Deve lançar RoutinesApiError quando o endpoint falha", async () => {
    // Arrange
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(500, { success: false }));
    const client = createRoutinesClient({
      baseUrl: "https://blog.dev",
      apiKey: "secret-key",
      fetch: fetchMock,
    });

    // Act & Assert
    await expect(client.submitDigest(DIGEST)).rejects.toBeInstanceOf(
      RoutinesApiError,
    );
  });
});
