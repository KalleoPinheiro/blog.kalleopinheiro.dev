// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as DRAFT_PATCH } from "@/app/api/routines/drafts/[id]/resubmit/route";
import { PATCH as PROPOSAL_PATCH } from "@/app/api/routines/proposals/[id]/resubmit/route";
import { getDraftRepository } from "@/modules/curation/data/draft.repository";
import { getProposalRepository } from "@/modules/curation/data/proposal.repository";
import { truncateAllTables } from "../../../setup/test-db";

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
  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    await truncateAllTables();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function seedInRevision(): Promise<string> {
    const proposal = await getProposalRepository().create({
      rawItemId: null,
      title: "T",
      angle: "A",
      targetAudience: "Devs",
      outline: ["um", "dois"],
    });
    await getProposalRepository().requestRevision(proposal.id, "Ajuste");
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
    const proposal = await getProposalRepository().create({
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
  let draftInput: {
    proposalId: string;
    title: string;
    slug: string;
    content: string;
    excerpt: string;
    tags: string[];
    category: string;
    coverImagePrompt: string | null;
  };

  beforeEach(async () => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
    await truncateAllTables();
    // Drafts require a real Proposal row (FK, spec §1.3).
    const proposal = await getProposalRepository().create({
      rawItemId: null,
      title: "Origem",
      angle: "Ângulo",
      targetAudience: "Devs",
      outline: ["Intro", "Corpo"],
    });
    draftInput = {
      proposalId: proposal.id,
      title: "T",
      slug: "um-rascunho",
      content: "# corpo",
      excerpt: "resumo",
      tags: ["ts"],
      category: "dev",
      coverImagePrompt: null,
    };
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve reenviar (200) e voltar o rascunho para pending", async () => {
    const created = await getDraftRepository().create(draftInput);
    await getDraftRepository().requestEdit(created.id, "Revise");
    const response = await DRAFT_PATCH(
      patch(created.id),
      contextFor(created.id),
    );
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.data.status).toBe("pending");
  });

  it("Deve responder 409 quando o rascunho não está em edit_requested", async () => {
    const created = await getDraftRepository().create(draftInput);
    const response = await DRAFT_PATCH(
      patch(created.id),
      contextFor(created.id),
    );
    expect(response.status).toBe(409);
  });
});
