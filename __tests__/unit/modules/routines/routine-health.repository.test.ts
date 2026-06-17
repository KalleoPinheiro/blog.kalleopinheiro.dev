import { beforeEach, describe, expect, it } from "vitest";
import {
  InMemoryRoutineHealthRepository,
  type RoutineHealthState,
} from "@/modules/routines/data/routine-health.repository";

describe("Dado o InMemoryRoutineHealthRepository", () => {
  let store: Map<string, RoutineHealthState>;
  let repo: InMemoryRoutineHealthRepository;

  beforeEach(() => {
    store = new Map();
    repo = new InMemoryRoutineHealthRepository(store);
  });

  it("Deve retornar estado zerado quando a rotina não tem registro", async () => {
    // Arrange / Act
    const state = await repo.get("ingest");

    // Assert
    expect(state).toEqual({ consecutiveFailures: 0, alerted: false });
  });

  it("Deve incrementar e retornar o novo estado quando registra uma falha", async () => {
    // Arrange / Act
    const first = await repo.recordFailure("ingest");
    const second = await repo.recordFailure("ingest");

    // Assert
    expect(first).toEqual({ consecutiveFailures: 1, alerted: false });
    expect(second).toEqual({ consecutiveFailures: 2, alerted: false });
  });

  it("Deve preservar a streak quando marca como alertada", async () => {
    // Arrange
    await repo.recordFailure("ideate");
    await repo.recordFailure("ideate");

    // Act
    await repo.markAlerted("ideate");

    // Assert
    expect(await repo.get("ideate")).toEqual({
      consecutiveFailures: 2,
      alerted: true,
    });
  });

  it("Deve zerar streak e alerted quando faz reset", async () => {
    // Arrange
    await repo.recordFailure("ideate");
    await repo.markAlerted("ideate");

    // Act
    await repo.reset("ideate");

    // Assert
    expect(await repo.get("ideate")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
  });

  it("Deve isolar o estado quando há falhas em rotinas diferentes", async () => {
    // Arrange / Act
    await repo.recordFailure("ingest");

    // Assert
    expect(await repo.get("enrich")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
  });
});
