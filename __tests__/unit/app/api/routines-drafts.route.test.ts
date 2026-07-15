// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/routines/drafts/route";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { truncateAllTables } from "../../../setup/test-db";

const KEY = "a-very-long-random-routines-key-0123456789";

function bodyFor(proposalId: string) {
  return {
    proposalId,
    title: "Um rascunho",
    slug: "um-rascunho",
    content: "# corpo do artigo",
    excerpt: "Resumo",
    tags: ["ts"],
    category: "dev",
    coverImagePrompt: null,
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
  return new Request("https://blog.dev/api/routines/drafts", init);
}

describe("Dado o POST /api/routines/drafts", () => {
  let approvedProposalId: string;

  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    await truncateAllTables();
    const proposal = await getProposalRepository().create({
      rawItemId: null,
      title: "Origem",
      angle: "Ângulo",
      targetAudience: "Devs",
      outline: ["Intro", "Corpo"],
    });
    await getProposalRepository().approve(proposal.id);
    approvedProposalId = proposal.id;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function authed(overrides: Partial<Parameters<typeof makeRequest>[0]> = {}) {
    return makeRequest({
      auth: `Bearer ${KEY}`,
      idempotencyKey: "11111111-1111-1111-1111-111111111111",
      body: bodyFor(approvedProposalId),
      ...overrides,
    });
  }

  it("Deve responder 401 quando o Bearer token é inválido", async () => {
    expect((await POST(authed({ auth: "Bearer wrong" }))).status).toBe(401);
  });

  it("Deve responder 400 quando o payload falha na validação", async () => {
    // slug com caixa alta viola o regex kebab-case
    const response = await POST(
      authed({ body: { ...bodyFor(approvedProposalId), slug: "Nope" } }),
    );
    expect(response.status).toBe(400);
  });

  it("Deve criar o draft (201) e consumir o Proposal (approved→drafted)", async () => {
    // Act
    const response = await POST(authed());
    const json = await response.json();

    // Assert
    expect(response.status).toBe(201);
    expect(json.data.status).toBe("pending");
    expect(
      (await getProposalRepository().findById(approvedProposalId))?.status,
    ).toBe("drafted");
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
    expect(await getDraftRepository().findAll()).toHaveLength(1);
  });

  it("Deve responder 409 quando o Proposal não está mais approved (já consumido)", async () => {
    // Arrange: primeira submissão consome o Proposal (approved→drafted)
    await POST(authed());

    // Act: outra chave reutiliza o mesmo proposalId já consumido
    const response = await POST(
      authed({ idempotencyKey: "22222222-2222-2222-2222-222222222222" }),
    );

    // Assert
    expect(response.status).toBe(409);
    expect(await getDraftRepository().findAll()).toHaveLength(1);
  });
});
