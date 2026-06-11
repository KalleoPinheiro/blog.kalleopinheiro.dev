import { describe, expect, it, vi } from "vitest";
import {
  createRoutinesClient,
  type RawItemPayload,
  RoutinesApiError,
} from "../../../routines/lib/routines-client";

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
