import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache:
    <TArgs extends unknown[], TResult>(
      fn: (...args: TArgs) => Promise<TResult>,
    ) =>
    (...args: TArgs) =>
      fn(...args),
}));

import { revalidateTag } from "next/cache";
import { POST } from "@/app/api/routines/publish-draft/route";
import { InMemoryDraftRepository } from "@/modules/curation/data/draft.repository";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const KEY = "a-very-long-random-routines-key-0123456789";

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
  return new Request("https://blog.dev/api/routines/publish-draft", {
    method: "POST",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

describe("Dado o POST /api/routines/publish-draft", () => {
  let approvedDraftId: string;

  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    const db = getDatabase();
    db.drafts.clear();
    db.posts.clear();
    db.idempotencyKeys.clear();

    const repo = new InMemoryDraftRepository(db.drafts);
    const draft = await repo.create({
      proposalId: "11111111-1111-4111-8111-111111111111",
      title: "Título do Post",
      slug: "titulo-do-post",
      content: `# corpo do artigo ${"palavra ".repeat(200)}`,
      excerpt: "Resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    });
    await repo.approve(draft.id);
    approvedDraftId = draft.id;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
    return makeRequest({
      auth: `Bearer ${KEY}`,
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
      body: { draftId: approvedDraftId },
      ...overrides,
    });
  }

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    expect((await POST(authed({ auth: "Bearer wrong" }))).status).toBe(401);
  });

  it("Deve responder 400 quando o payload não contém um draftId válido", async () => {
    const response = await POST(authed({ body: { draftId: "not-a-uuid" } }));
    expect(response.status).toBe(400);
  });

  it("Deve criar o post e publicar o draft (201)", async () => {
    // Act
    const response = await POST(authed());
    const json = await response.json();

    // Assert
    expect(response.status).toBe(201);
    expect(json.data.draft.status).toBe("published");
    expect(json.data.post.slug).toBe("titulo-do-post");
    expect(getDatabase().posts.size).toBe(1);
    expect(revalidateTag).toHaveBeenCalledWith("posts:home", "max");
  });

  it("Deve repetir a resposta original quando a mesma chave reentrega (replay)", async () => {
    // Arrange
    const first = await (await POST(authed())).json();

    // Act
    const replay = await POST(authed());
    const json = await replay.json();

    // Assert
    expect(replay.status).toBe(201);
    expect(json.data.post.id).toBe(first.data.post.id);
    expect(getDatabase().posts.size).toBe(1);
  });

  it("Deve responder 409 quando o draft não está mais approved (já publicado)", async () => {
    // Arrange: publish once
    await POST(authed());

    // Act: second publish attempt with a different key
    const response = await POST(
      authed({ idempotencyKey: "22222222-2222-4222-8222-222222222222" }),
    );

    // Assert
    expect(response.status).toBe(409);
    expect(getDatabase().posts.size).toBe(1);
  });

  it("Deve responder 409 quando o slug já está ocupado", async () => {
    // Arrange: publish once to occupy the slug
    await POST(authed());

    // Arrange: create another approved draft with the same slug
    const db = getDatabase();
    const repo = new InMemoryDraftRepository(db.drafts);
    const duplicate = await repo.create({
      proposalId: "22222222-2222-4222-8222-222222222222",
      title: "Outro",
      slug: "titulo-do-post",
      content: "corpo",
      excerpt: "resumo",
      tags: [],
      category: "dev",
      coverImagePrompt: null,
    });
    await repo.approve(duplicate.id);

    // Act
    const response = await POST(
      authed({
        idempotencyKey: "33333333-3333-4333-8333-333333333333",
        body: { draftId: duplicate.id },
      }),
    );

    // Assert
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error.message).toMatch(/slug/i);
  });

  it("Deve responder 409 quando a categoria do draft não é uma CategoryKey válida", async () => {
    // Arrange: approved draft with an invalid category
    const db = getDatabase();
    const repo = new InMemoryDraftRepository(db.drafts);
    const badDraft = await repo.create({
      proposalId: "44444444-4444-4444-8444-444444444444",
      title: "Outro",
      slug: "cat-invalida",
      content: "corpo",
      excerpt: "resumo",
      tags: [],
      category: "nao-existe",
      coverImagePrompt: null,
    });
    await repo.approve(badDraft.id);

    // Act
    const response = await POST(
      authed({
        idempotencyKey: "44444444-4444-4444-8444-444444444444",
        body: { draftId: badDraft.id },
      }),
    );

    // Assert
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error.message).toMatch(/category/i);
  });
});
