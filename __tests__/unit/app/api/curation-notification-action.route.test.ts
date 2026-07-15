import { beforeEach, describe, expect, it, vi } from "vitest";
import { truncateAllTables } from "../../../setup/test-db";

vi.mock("@/modules/auth/services/session", () => ({
  requireAdminSession: vi.fn(),
}));

import { POST } from "@/app/api/curation/notifications/action/route";
import { requireAdminSession } from "@/modules/auth/services/session";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";

const sessionMock = vi.mocked(requireAdminSession);

const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

function jsonRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("http://localhost/api/curation/notifications/action", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function seedPendingProposalId(): Promise<string> {
  const proposal = await getProposalRepository().create({
    rawItemId: null,
    title: "Título",
    angle: "Ângulo",
    targetAudience: "Devs",
    outline: ["Intro"],
  });
  return proposal.id;
}

async function seedPendingDraftId(): Promise<string> {
  // FK real do Postgres: o draft precisa apontar para uma proposal existente.
  const proposalId = await seedPendingProposalId();
  const draft = await getDraftRepository().create({
    proposalId,
    title: "Título",
    slug: "rascunho-acao",
    content: "# corpo",
    excerpt: "resumo",
    tags: ["ts"],
    category: "dev",
    coverImagePrompt: null,
  });
  return draft.id;
}

beforeEach(async () => {
  await truncateAllTables();
  sessionMock.mockReset();
});

describe("Dado o POST /api/curation/notifications/action", () => {
  it("Deve responder 401 quando não há sessão", async () => {
    // Arrange
    sessionMock.mockResolvedValue(null);

    // Act
    const response = await POST(
      jsonRequest({ kind: "proposal", id: adminClaims.sub, action: "approve" }),
    );

    // Assert
    expect(response.status).toBe(401);
  });

  it("Deve responder 401 quando a sessão não é admin", async () => {
    // Arrange: requireAdminSession returns null for a non-admin/absent session
    sessionMock.mockResolvedValue(null);

    // Act
    const response = await POST(
      jsonRequest({ kind: "proposal", id: adminClaims.sub, action: "approve" }),
    );

    // Assert
    expect(response.status).toBe(401);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);

    // Act
    const response = await POST(jsonRequest("{not json"));

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o payload é inválido", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);

    // Act
    const response = await POST(
      jsonRequest({ kind: "proposal", id: "x", action: "approve" }),
    );

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve aprovar a proposta e responder 200 quando a sessão é admin", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);
    const id = await seedPendingProposalId();

    // Act
    const response = await POST(
      jsonRequest({ kind: "proposal", id, action: "approve" }),
    );

    // Assert
    expect(response.status).toBe(200);
    expect((await getProposalRepository().findById(id))?.status).toBe(
      "approved",
    );
  });

  it("Deve responder 409 quando o item não está no estado esperado", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);

    // Act
    const response = await POST(
      jsonRequest({
        kind: "proposal",
        id: "33333333-3333-4333-8333-333333333333",
        action: "approve",
      }),
    );

    // Assert
    expect(response.status).toBe(409);
  });

  it("Deve responder 400 quando se tenta rejeitar um draft (unsupported)", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);
    const id = await seedPendingDraftId();

    // Act
    const response = await POST(
      jsonRequest({ kind: "draft", id, action: "reject" }),
    );

    // Assert
    expect(response.status).toBe(400);
  });

  it("Deve responder 403 quando a requisição não é same-origin (S3)", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);

    // Act
    const response = await POST(
      jsonRequest(
        { kind: "proposal", id: adminClaims.sub, action: "approve" },
        { "sec-fetch-site": "cross-site" },
      ),
    );

    // Assert
    expect(response.status).toBe(403);
  });
});
