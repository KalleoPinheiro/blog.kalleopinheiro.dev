import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/routines/raw-items/[id]/route";
import { InMemoryRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const KEY = "a-very-long-random-routines-key-0123456789";

function makeRequest(auth?: string): Request {
  const headers: Record<string, string> = {};
  if (auth !== undefined) {
    headers.authorization = auth;
  }
  return new Request("https://blog.dev/api/routines/raw-items/x", { headers });
}

function contextFor(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("Dado o GET /api/routines/raw-items/[id] (spec 008 §5)", () => {
  let rawItemId: string;

  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    const db = getDatabase();
    db.rawItems.clear();
    const repo = new InMemoryRawItemRepository(db.rawItems);
    const item = await repo.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/artigo",
      title: "Artigo",
      summary: null,
      publishedAt: null,
      tags: [],
    });
    rawItemId = item.id;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    // Arrange / Act
    const response = await GET(
      makeRequest("Bearer wrong"),
      contextFor(rawItemId),
    );

    // Assert
    expect(response.status).toBe(401);
  });

  it("Deve responder 400 quando o id não é um UUID", async () => {
    // Arrange / Act
    const response = await GET(
      makeRequest(`Bearer ${KEY}`),
      contextFor("not-a-uuid"),
    );

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 404 quando o id não existe", async () => {
    // Arrange / Act
    const response = await GET(
      makeRequest(`Bearer ${KEY}`),
      contextFor("99999999-9999-4999-8999-999999999999"),
    );

    // Assert
    expect(response.status).toBe(404);
  });

  it("Deve responder 200 com o raw item quando o id existe", async () => {
    // Arrange / Act
    const response = await GET(
      makeRequest(`Bearer ${KEY}`),
      contextFor(rawItemId),
    );

    // Assert
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      id: rawItemId,
      sourceUrl: "https://example.com/artigo",
    });
  });
});
