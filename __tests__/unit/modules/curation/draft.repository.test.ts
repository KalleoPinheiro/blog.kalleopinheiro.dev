import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryDraftRepository } from "@/modules/curation/data/draft.repository";
import type { CreateDraftInput } from "@/modules/curation/domain/curation.types";

const PROPOSAL_ID = "11111111-1111-4111-8111-111111111111";
const POST_ID = "22222222-2222-4222-8222-222222222222";

const input: CreateDraftInput = {
  proposalId: PROPOSAL_ID,
  title: "Título",
  slug: "meu-rascunho",
  content: "# corpo",
  excerpt: "resumo",
  tags: ["ts"],
  category: "dev",
  coverImagePrompt: null,
};

describe("Dado o InMemoryDraftRepository", () => {
  let repository: InMemoryDraftRepository;

  beforeEach(() => {
    repository = new InMemoryDraftRepository(new Map());
  });

  it("Deve criar um rascunho 'pending' com campos de revisão/publicação nulos", async () => {
    const created = await repository.create(input);
    expect(created.status).toBe("pending");
    expect(created.editNotes).toBeNull();
    expect(created.approvedAt).toBeNull();
    expect(created.publishedPostId).toBeNull();
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve recuperar um rascunho pelo id", async () => {
    const created = await repository.create(input);
    expect(await repository.findById(created.id)).toEqual(created);
  });

  it("Deve aprovar registrando approvedAt", async () => {
    const created = await repository.create(input);
    const approved = await repository.approve(created.id);
    expect(approved?.status).toBe("approved");
    expect(approved?.approvedAt).not.toBeNull();
  });

  it("Deve solicitar edição guardando as notas", async () => {
    const created = await repository.create(input);
    const edit = await repository.requestEdit(created.id, "Revise a intro");
    expect(edit?.status).toBe("edit_requested");
    expect(edit?.editNotes).toBe("Revise a intro");
  });

  it("Deve limpar editNotes ao reenviar (reset G16)", async () => {
    const created = await repository.create(input);
    await repository.requestEdit(created.id, "Revise");
    const resubmitted = await repository.resubmit(created.id);
    expect(resubmitted?.status).toBe("pending");
    expect(resubmitted?.editNotes).toBeNull();
  });

  it("Deve publicar a partir de approved fixando publishedPostId", async () => {
    const created = await repository.create(input);
    await repository.approve(created.id);
    const published = await repository.publish(created.id, POST_ID);
    expect(published?.status).toBe("published");
    expect(published?.publishedPostId).toBe(POST_ID);
  });

  it("Deve retornar undefined em CAS miss (publish fora de approved)", async () => {
    const created = await repository.create(input);
    // publish exige 'approved'; ainda está 'pending'
    expect(await repository.publish(created.id, POST_ID)).toBeUndefined();
  });

  it("Deve retornar undefined ao transicionar id inexistente", async () => {
    expect(await repository.approve("missing")).toBeUndefined();
  });

  it("Deve encontrar o rascunho pelo publishedPostId (Fase 5 retry lookup)", async () => {
    const created = await repository.create(input);
    await repository.approve(created.id);
    await repository.publish(created.id, POST_ID);

    const found = await repository.findByPublishedPostId(POST_ID);

    expect(found?.id).toBe(created.id);
  });

  it("Deve retornar undefined quando nenhum rascunho publicou esse post", async () => {
    expect(await repository.findByPublishedPostId(POST_ID)).toBeUndefined();
  });
});
