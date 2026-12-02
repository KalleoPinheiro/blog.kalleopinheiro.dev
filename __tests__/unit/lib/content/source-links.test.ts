import { describe, expect, it } from "vitest";
import {
  checkSourceUrl,
  publishedSourceUrls,
} from "@/lib/content/source-links";

function fetchStatus(status: number, on: "HEAD" | "GET" | "both" = "both") {
  return (async (_url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (on !== "both" && method !== on) {
      return new Response(null, { status: 405 });
    }
    return new Response(null, { status });
  }) as typeof fetch;
}

describe("Dado as URLs de sources", () => {
  it("Deve listar só as URLs dos posts publicados", () => {
    const urls = publishedSourceUrls([
      {
        status: "published",
        sources: [
          { url: "https://example.com/b" },
          { url: "https://example.com/a" },
        ],
      },
      { status: "draft", sources: [{ url: "https://example.com/draft" }] },
      { status: "published" },
    ]);

    expect(urls).toEqual(["https://example.com/a", "https://example.com/b"]);
  });

  it("Deve aceitar um HEAD 200 sem chamar o GET", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      calls.push(init?.method ?? "GET");
      return new Response(null, { status: 200 });
    }) as typeof fetch;

    const result = await checkSourceUrl("https://example.com/ok", fetchImpl);

    expect(result.ok).toBe(true);
    expect(result.status).toBe(200);
    expect(calls).toEqual(["HEAD"]);
  });

  it("Deve cair no GET quando o HEAD não resolve, e tolerar 403 e 429", async () => {
    const headFails = await checkSourceUrl(
      "https://example.com/method",
      fetchStatus(200, "GET"),
    );
    expect(headFails.ok).toBe(true);
    expect(headFails.detail).toContain("HEAD 405");
    expect(headFails.detail).toContain("GET 200");

    const forbidden = await checkSourceUrl(
      "https://x.com/status/1",
      fetchStatus(403, "HEAD"),
    );
    expect(forbidden.ok).toBe(true);
    expect(forbidden.status).toBe(403);

    const limited = await checkSourceUrl(
      "https://example.com/slow",
      fetchStatus(429, "GET"),
    );
    expect(limited.ok).toBe(true);
    expect(limited.status).toBe(429);
  });

  it("Deve falhar em 404 e em erro de rede nos dois métodos", async () => {
    const missing = await checkSourceUrl(
      "https://example.com/missing",
      fetchStatus(404),
    );
    expect(missing.ok).toBe(false);
    expect(missing.status).toBe(404);

    const down = (async () => {
      throw new Error("timeout");
    }) as typeof fetch;
    const result = await checkSourceUrl("https://example.com/down", down);
    expect(result.ok).toBe(false);
    expect(result.status).toBeNull();
    expect(result.detail).toContain("timeout");
  });
});
