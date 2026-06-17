import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryRoutineHealthRepository } from "@/modules/routines/data/routine-health.repository";

describe("Dado o InMemoryRoutineHealthRepository", () => {
  let store: Map<string, number>;
  let repo: InMemoryRoutineHealthRepository;

  beforeEach(() => {
    store = new Map();
    repo = new InMemoryRoutineHealthRepository(store);
  });

  it("Deve começar em 0 para uma rotina sem registro", async () => {
    expect(await repo.get("ingest")).toBe(0);
  });

  it("Deve incrementar e retornar a nova streak", async () => {
    expect(await repo.increment("ingest")).toBe(1);
    expect(await repo.increment("ingest")).toBe(2);
    expect(await repo.get("ingest")).toBe(2);
  });

  it("Deve zerar a streak com reset", async () => {
    await repo.increment("ideate");
    await repo.reset("ideate");
    expect(await repo.get("ideate")).toBe(0);
  });

  it("Deve isolar as streaks por rotina", async () => {
    await repo.increment("ingest");
    expect(await repo.get("enrich")).toBe(0);
  });
});
