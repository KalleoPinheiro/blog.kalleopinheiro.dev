import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as DRAFT_PATCH } from "@/app/api/routines/drafts/[id]/resubmit/route";
import { PATCH as PROPOSAL_PATCH } from "@/app/api/routines/proposals/[id]/resubmit/route";
import { InMemoryDraftRepository } from "@/modules/curation/data/draft.repository";
import { InMemoryProposalRepository } from "@/modules/curation/data/proposal.repository";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const KEY = "a-very-long-random-routines-key-0123456789";

function patch(id: string, auth = `Bearer ${KEY}`): Request {
  return new Request(`https://blog.dev/api/routines/x/${id}/resubmit`, {
    method: "PATCH",
    headers: { authorization: auth },
  });
}

function contextFor(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("Dado o PATCH /api/routines/proposals/{id}/resubmit", () => {
  let repo: InMemoryProposalRepository;

  beforeEach(() => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    const db = getDatabase();
    db.proposals.clear();
    repo = new InMemoryProposalRepository(db.proposals);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function seedInRevision(): Promise<string> {
    const proposal = await repo.create({
      rawItemId: null,
      title: "T",
      angle: "A",
      targetAudience: "Devs",
      outline: ["um", "dois"],
    });
    await repo.requestRevision(proposal.id, "Ajuste");
    return proposal.id;
  }

  it("Deve responder 401 sem Bearer válido", async () => {
    const id = await seedInRevision();
    const response = await PROPOSAL_PATCH(
      patch(id, "Bearer no"),
      contextFor(id),
    );
    expect(response.status).toBe(401);
  });

  it("Deve reenviar (200) e voltar a proposta para pending", async () => {
    const id = await seedInRevision();
    const response = await PROPOSAL_PATCH(patch(id), contextFor(id));
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.data.status).toBe("pending");
  });

  it("Deve responder 409 quando a proposta não está em revision_requested", async () => {
    const proposal = await repo.create({
      rawItemId: null,
      title: "T",
      angle: "A",
      targetAudience: "Devs",
      outline: ["um", "dois"],
    });
    const response = await PROPOSAL_PATCH(
      patch(proposal.id),
      contextFor(proposal.id),
    );
    expect(response.status).toBe(409);
  });
});

describe("Dado o PATCH /api/routines/drafts/{id}/resubmit", () => {
  let repo: InMemoryDraftRepository;

  beforeEach(() => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    const db = getDatabase();
    db.drafts.clear();
    repo = new InMemoryDraftRepository(db.drafts);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const draftInput = {
    proposalId: "11111111-1111-4111-8111-111111111111",
    title: "T",
    slug: "um-rascunho",
    content: "# corpo",
    excerpt: "resumo",
    tags: ["ts"],
    category: "dev",
    coverImagePrompt: null,
  };

  it("Deve reenviar (200) e voltar o rascunho para pending", async () => {
    const created = await repo.create(draftInput);
    await repo.requestEdit(created.id, "Revise");
    const response = await DRAFT_PATCH(
      patch(created.id),
      contextFor(created.id),
    );
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.data.status).toBe("pending");
  });

  it("Deve responder 409 quando o rascunho não está em edit_requested", async () => {
    const created = await repo.create(draftInput);
    const response = await DRAFT_PATCH(
      patch(created.id),
      contextFor(created.id),
    );
    expect(response.status).toBe(409);
  });
});
