import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getProposals } from "@/app/api/routines/proposals/route";
import { GET as getRawItems } from "@/app/api/routines/raw-items/route";
import { InMemoryProposalRepository } from "@/modules/curation/data/proposal.repository";
import { InMemoryRawItemRepository } from "@/modules/curation/data/raw-item.repository";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const KEY = "a-very-long-random-routines-key-0123456789";

function request(url: string, auth?: string): Request {
  const headers: Record<string, string> = {};
  if (auth !== undefined) {
    headers.authorization = auth;
  }
  return new Request(url, { method: "GET", headers });
}

function authed(url: string): Request {
  return request(url, `Bearer ${KEY}`);
}

beforeEach(() => {
  vi.stubEnv("ROUTINES_API_KEY", KEY);
  const db = getDatabase();
  db.rawItems.clear();
  db.proposals.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o GET /api/routines/raw-items", () => {
  async function seedRawItems(): Promise<void> {
    const repo = new InMemoryRawItemRepository(getDatabase().rawItems);
    const queued = await repo.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/a",
      title: "Na fila",
      summary: null,
      publishedAt: null,
      tags: [],
    });
    await repo.queue(queued.id);
    await repo.create({
      sourceType: "rss",
      sourceUrl: "https://example.com/b",
      title: "Novo",
      summary: null,
      publishedAt: null,
      tags: [],
    });
  }

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    const response = await getRawItems(
      request("https://blog.dev/api/routines/raw-items", "Bearer wrong"),
    );
    expect(response.status).toBe(401);
  });

  it("Deve listar apenas os itens com o status pedido (?status=queued)", async () => {
    // Arrange
    await seedRawItems();

    // Act
    const response = await getRawItems(
      authed("https://blog.dev/api/routines/raw-items?status=queued"),
    );
    const json = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].status).toBe("queued");
  });

  it("Deve listar todos quando nenhum status é informado", async () => {
    await seedRawItems();
    const json = await (
      await getRawItems(authed("https://blog.dev/api/routines/raw-items"))
    ).json();
    expect(json.data).toHaveLength(2);
  });

  it("Deve responder 400 quando o status é inválido", async () => {
    const response = await getRawItems(
      authed("https://blog.dev/api/routines/raw-items?status=nope"),
    );
    expect(response.status).toBe(400);
  });
});

describe("Dado o GET /api/routines/proposals", () => {
  async function seedProposals(): Promise<void> {
    const repo = new InMemoryProposalRepository(getDatabase().proposals);
    const approved = await repo.create({
      rawItemId: null,
      title: "Aprovada",
      angle: "Ângulo",
      targetAudience: "Devs",
      outline: ["Intro"],
    });
    await repo.approve(approved.id);
    await repo.create({
      rawItemId: null,
      title: "Pendente",
      angle: "Ângulo",
      targetAudience: "Devs",
      outline: ["Intro"],
    });
  }

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    const response = await getProposals(
      request("https://blog.dev/api/routines/proposals", "Bearer wrong"),
    );
    expect(response.status).toBe(401);
  });

  it("Deve listar apenas as propostas aprovadas (?status=approved)", async () => {
    // Arrange
    await seedProposals();

    // Act
    const response = await getProposals(
      authed("https://blog.dev/api/routines/proposals?status=approved"),
    );
    const json = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(json.data).toHaveLength(1);
    expect(json.data[0].status).toBe("approved");
  });

  it("Deve responder 400 quando o status é inválido", async () => {
    const response = await getProposals(
      authed("https://blog.dev/api/routines/proposals?status=nope"),
    );
    expect(response.status).toBe(400);
  });
});
