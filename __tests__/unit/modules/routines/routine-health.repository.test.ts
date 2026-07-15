// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { getRoutineHealthRepository } from "@/modules/routines/data/routine-health.repository";
import { truncateAllTables } from "../../../setup/test-db";

describe("Dado o PostgresRoutineHealthRepository", () => {
  beforeEach(truncateAllTables);

  it("Deve retornar estado zerado quando a rotina não tem registro", async () => {
    // Arrange / Act
    const state = await getRoutineHealthRepository().get("ingest");

    // Assert
    expect(state).toEqual({ consecutiveFailures: 0, alerted: false });
  });

  it("Deve incrementar e retornar o novo estado quando registra uma falha", async () => {
    // Arrange / Act
    const first = await getRoutineHealthRepository().recordFailure("ingest");
    const second = await getRoutineHealthRepository().recordFailure("ingest");

    // Assert
    expect(first).toEqual({ consecutiveFailures: 1, alerted: false });
    expect(second).toEqual({ consecutiveFailures: 2, alerted: false });
  });

  it("Deve preservar a streak quando marca como alertada", async () => {
    // Arrange
    await getRoutineHealthRepository().recordFailure("ideate");
    await getRoutineHealthRepository().recordFailure("ideate");

    // Act
    await getRoutineHealthRepository().markAlerted("ideate");

    // Assert
    expect(await getRoutineHealthRepository().get("ideate")).toEqual({
      consecutiveFailures: 2,
      alerted: true,
    });
  });

  it("Deve zerar streak e alerted quando faz reset", async () => {
    // Arrange
    await getRoutineHealthRepository().recordFailure("ideate");
    await getRoutineHealthRepository().markAlerted("ideate");

    // Act
    await getRoutineHealthRepository().reset("ideate");

    // Assert
    expect(await getRoutineHealthRepository().get("ideate")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
  });

  it("Deve isolar o estado quando há falhas em rotinas diferentes", async () => {
    // Arrange / Act
    await getRoutineHealthRepository().recordFailure("ingest");

    // Assert
    expect(await getRoutineHealthRepository().get("enrich")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
  });
});
