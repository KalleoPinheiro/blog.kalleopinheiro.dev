import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { InMemoryRoutineHealthRepository } from "@/modules/routines/data/routine-health.repository";
import {
  type RoutineFailureNotifier,
  recordRoutineRun,
} from "@/modules/routines/health/record-routine-run";

describe("Dado o recordRoutineRun", () => {
  let store: Map<string, number>;
  let repo: InMemoryRoutineHealthRepository;
  let notify: Mock<RoutineFailureNotifier>;

  beforeEach(() => {
    store = new Map();
    repo = new InMemoryRoutineHealthRepository(store);
    notify = vi.fn<RoutineFailureNotifier>();
  });

  it("Deve zerar a streak e não alertar quando o run é 'ok'", async () => {
    // Arrange
    store.set("ingest", 2);

    // Act
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "ingest", status: "ok" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 0, alerted: false });
    expect(await repo.get("ingest")).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it("Deve incrementar sem alertar abaixo do limite", async () => {
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "ideate", status: "failed" },
      3,
    );

    expect(outcome).toEqual({ consecutiveFailures: 1, alerted: false });
    expect(notify).not.toHaveBeenCalled();
  });

  it("Deve alertar exatamente ao cruzar o limite", async () => {
    // Arrange: já com 2 falhas; a próxima cruza o limite (3)
    store.set("enrich", 2);

    // Act
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "enrich", status: "failed" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 3, alerted: true });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({
      routine: "enrich",
      consecutiveFailures: 3,
    });
  });

  it("Deve não re-alertar em falhas além do limite (sem spam)", async () => {
    // Arrange: já passou do limite
    store.set("ingest", 3);

    // Act
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "ingest", status: "failed" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 4, alerted: false });
    expect(notify).not.toHaveBeenCalled();
  });

  it("Deve usar o limite padrão (3) quando não informado", async () => {
    store.set("ingest", 2);
    const outcome = await recordRoutineRun(repo, notify, {
      routine: "ingest",
      status: "failed",
    });
    expect(outcome.alerted).toBe(true);
  });
});
