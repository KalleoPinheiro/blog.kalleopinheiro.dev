import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryProposalRepository } from "@/modules/curation/data/proposal.repository";
import type { CreateProposalInput } from "@/modules/curation/domain/curation.types";

const input: CreateProposalInput = {
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
};

describe("Dado o InMemoryProposalRepository", () => {
  let repository: InMemoryProposalRepository;

  beforeEach(() => {
    repository = new InMemoryProposalRepository(new Map());
  });

  it("Deve criar uma proposta com status 'pending' e campos de revisão nulos", async () => {
    const created = await repository.create(input);
    expect(created.status).toBe("pending");
    expect(created.revisionNotes).toBeNull();
    expect(created.reviewedAt).toBeNull();
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve recuperar uma proposta pelo id", async () => {
    const created = await repository.create(input);
    expect(await repository.findById(created.id)).toEqual(created);
  });

  it("Deve aprovar registrando reviewedAt", async () => {
    const created = await repository.create(input);
    const approved = await repository.approve(created.id);
    expect(approved?.status).toBe("approved");
    expect(approved?.reviewedAt).not.toBeNull();
  });

  it("Deve rejeitar registrando reviewedAt", async () => {
    const created = await repository.create(input);
    const rejected = await repository.reject(created.id);
    expect(rejected?.status).toBe("rejected");
    expect(rejected?.reviewedAt).not.toBeNull();
  });

  it("Deve solicitar revisão guardando as notas e reviewedAt", async () => {
    const created = await repository.create(input);
    const revised = await repository.requestRevision(
      created.id,
      "Ajuste o título",
    );
    expect(revised?.status).toBe("revision_requested");
    expect(revised?.revisionNotes).toBe("Ajuste o título");
    expect(revised?.reviewedAt).not.toBeNull();
  });

  it("Deve limpar notas e reviewedAt ao reenviar (reset G16)", async () => {
    const created = await repository.create(input);
    await repository.requestRevision(created.id, "Ajuste");
    const resubmitted = await repository.resubmit(created.id);
    expect(resubmitted?.status).toBe("pending");
    expect(resubmitted?.revisionNotes).toBeNull();
    expect(resubmitted?.reviewedAt).toBeNull();
  });

  it("Deve marcar como drafted a partir de approved", async () => {
    const created = await repository.create(input);
    await repository.approve(created.id);
    expect((await repository.markDrafted(created.id))?.status).toBe("drafted");
  });

  it("Deve retornar undefined em CAS miss (transição fora do estado)", async () => {
    const created = await repository.create(input);
    // markDrafted exige 'approved'; ainda está 'pending'
    expect(await repository.markDrafted(created.id)).toBeUndefined();
  });

  it("Deve retornar undefined ao transicionar id inexistente", async () => {
    expect(await repository.approve("missing")).toBeUndefined();
  });
});
