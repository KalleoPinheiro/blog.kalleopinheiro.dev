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

  it("Deve começar zerado para uma rotina sem registro", async () => {
    expect(await repo.get("ingest")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
  });

  it("Deve incrementar a streak e retornar o novo estado", async () => {
    expect(await repo.recordFailure("ingest")).toEqual({
      consecutiveFailures: 1,
      alerted: false,
    });
    expect(await repo.recordFailure("ingest")).toEqual({
      consecutiveFailures: 2,
      alerted: false,
    });
  });

  it("Deve preservar a streak ao marcar como alertada", async () => {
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

  it("Deve zerar streak e alerted com reset", async () => {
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

  it("Deve isolar o estado por rotina", async () => {
    await repo.recordFailure("ingest");
    expect(await repo.get("enrich")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
  });
});
