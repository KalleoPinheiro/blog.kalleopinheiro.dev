// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  getProposalRepository,
  PostgresProposalRepository,
} from "@/modules/curation/data/proposal.repository";
import type { CreateProposalInput } from "@/modules/curation/domain/curation.types";
import { truncateAllTables } from "../../../setup/test-db";

const MISSING_ID = "99999999-9999-4999-8999-999999999999";

const input: CreateProposalInput = {
  rawItemId: null,
  title: "Título",
  angle: "Ângulo",
  targetAudience: "Devs",
  outline: ["Intro", "Corpo"],
};

describe("Dado o PostgresProposalRepository", () => {
  beforeEach(truncateAllTables);

  it("Deve retornar o adapter Postgres via getProposalRepository", () => {
    // Act + Assert
    expect(getProposalRepository()).toBeInstanceOf(PostgresProposalRepository);
  });

  it("Deve criar uma proposta com status 'pending' e campos de revisão nulos", async () => {
    // Act
    const created = await getProposalRepository().create(input);

    // Assert
    expect(created.status).toBe("pending");
    expect(created.revisionNotes).toBeNull();
    expect(created.reviewedAt).toBeNull();
    expect(created.createdAt).toBe(created.updatedAt);
  });

  it("Deve recuperar uma proposta pelo id", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);

    // Act + Assert
    expect(await getProposalRepository().findById(created.id)).toEqual(created);
  });

  it("Deve aprovar registrando reviewedAt", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);

    // Act
    const approved = await getProposalRepository().approve(created.id);

    // Assert
    expect(approved?.status).toBe("approved");
    expect(approved?.reviewedAt).not.toBeNull();
  });

  it("Deve rejeitar registrando reviewedAt", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);

    // Act
    const rejected = await getProposalRepository().reject(created.id);

    // Assert
    expect(rejected?.status).toBe("rejected");
    expect(rejected?.reviewedAt).not.toBeNull();
  });

  it("Deve solicitar revisão guardando as notas e reviewedAt", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);

    // Act
    const revised = await getProposalRepository().requestRevision(
      created.id,
      "Ajuste o título",
    );

    // Assert
    expect(revised?.status).toBe("revision_requested");
    expect(revised?.revisionNotes).toBe("Ajuste o título");
    expect(revised?.reviewedAt).not.toBeNull();
  });

  it("Deve limpar notas e reviewedAt ao reenviar (reset G16)", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);
    await getProposalRepository().requestRevision(created.id, "Ajuste");

    // Act
    const resubmitted = await getProposalRepository().resubmit(created.id);

    // Assert
    expect(resubmitted?.status).toBe("pending");
    expect(resubmitted?.revisionNotes).toBeNull();
    expect(resubmitted?.reviewedAt).toBeNull();
  });

  it("Deve marcar como drafted a partir de approved", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);
    await getProposalRepository().approve(created.id);

    // Act + Assert
    expect(
      (await getProposalRepository().markDrafted(created.id))?.status,
    ).toBe("drafted");
  });

  it("Deve retornar undefined em CAS miss (transição fora do estado)", async () => {
    // Arrange
    const created = await getProposalRepository().create(input);

    // Act + Assert: markDrafted exige 'approved'; ainda está 'pending'
    expect(
      await getProposalRepository().markDrafted(created.id),
    ).toBeUndefined();
  });

  it("Deve retornar undefined ao transicionar id inexistente", async () => {
    // Act + Assert
    expect(await getProposalRepository().approve(MISSING_ID)).toBeUndefined();
  });
});
