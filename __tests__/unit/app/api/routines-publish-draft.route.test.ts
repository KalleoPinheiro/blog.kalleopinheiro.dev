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

// @vitest-environment node
import { revalidateTag } from "next/cache";
import { POST } from "@/app/api/routines/publish-draft/route";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import type { CreateDraftInput } from "@/modules/curation/domain/curation.types";
import { getPostRepository } from "@/modules/posts/data/post.repository";
import { truncateAllTables } from "../../../setup/test-db";

const KEY = "a-very-long-random-routines-key-0123456789";

/** Drafts require a real Proposal row (FK, spec §1.3) — seeds one per call. */
async function seedProposalId(): Promise<string> {
  const proposal = await getProposalRepository().create({
    rawItemId: null,
    title: "Origem",
    angle: "Ângulo",
    targetAudience: "Devs",
    outline: ["Intro", "Corpo"],
  });
  return proposal.id;
}

/** Creates and approves a Draft via the real Postgres repository. */
async function createApprovedDraft(
  overrides: Partial<CreateDraftInput> = {},
): Promise<string> {
  const draft = await getDraftRepository().create({
    proposalId: await seedProposalId(),
    title: "Título do Post",
    slug: "titulo-do-post",
    content: `# corpo do artigo ${"palavra ".repeat(200)}`,
    excerpt: "Resumo",
    tags: ["ts"],
    category: "dev",
    coverImagePrompt: null,
    ...overrides,
  });
  await getDraftRepository().approve(draft.id);
  return draft.id;
}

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
    await truncateAllTables();
    approvedDraftId = await createApprovedDraft();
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
    expect(await getPostRepository().findAll()).toHaveLength(1);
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
    expect(await getPostRepository().findAll()).toHaveLength(1);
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
    expect(await getPostRepository().findAll()).toHaveLength(1);
  });

  it("Deve responder 409 quando o slug já está ocupado", async () => {
    // Arrange: publish once to occupy the slug
    await POST(authed());

    // Arrange: create another approved draft with the same slug
    const duplicateId = await createApprovedDraft({
      title: "Outro",
      slug: "titulo-do-post",
      content: "corpo",
      excerpt: "resumo",
      tags: [],
    });

    // Act
    const response = await POST(
      authed({
        idempotencyKey: "33333333-3333-4333-8333-333333333333",
        body: { draftId: duplicateId },
      }),
    );

    // Assert
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error.message).toMatch(/slug/i);
  });

  it("Deve responder 409 quando a categoria do draft não é uma CategoryKey válida", async () => {
    // Arrange: approved draft with an invalid category
    const badDraftId = await createApprovedDraft({
      title: "Outro",
      slug: "cat-invalida",
      content: "corpo",
      excerpt: "resumo",
      tags: [],
      category: "nao-existe",
    });

    // Act
    const response = await POST(
      authed({
        idempotencyKey: "44444444-4444-4444-8444-444444444444",
        body: { draftId: badDraftId },
      }),
    );

    // Assert
    expect(response.status).toBe(409);
    const json = await response.json();
    expect(json.error.message).toMatch(/category/i);
  });
});
