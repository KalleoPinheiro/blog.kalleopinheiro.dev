import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import {
  InMemoryRoutineHealthRepository,
  type RoutineHealthState,
} from "@/modules/routines/data/routine-health.repository";
import {
  type RoutineFailureNotifier,
  recordRoutineRun,
} from "@/modules/routines/health/record-routine-run";

describe("Dado o recordRoutineRun", () => {
  let store: Map<string, RoutineHealthState>;
  let repo: InMemoryRoutineHealthRepository;
  let notify: Mock<RoutineFailureNotifier>;

  beforeEach(() => {
    store = new Map();
    repo = new InMemoryRoutineHealthRepository(store);
    notify = vi.fn<RoutineFailureNotifier>();
  });

  it("Deve zerar a streak e não alertar quando o run é 'ok'", async () => {
    // Arrange
    store.set("ingest", { consecutiveFailures: 2, alerted: true });

    // Act
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "ingest", status: "ok" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 0, alerted: false });
    expect(await repo.get("ingest")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it("Deve incrementar sem alertar quando ainda está abaixo do limite", async () => {
    // Arrange / Act
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "ideate", status: "failed" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 1, alerted: false });
    expect(notify).not.toHaveBeenCalled();
  });

  it("Deve alertar e marcar 'alerted' quando cruza o limite", async () => {
    // Arrange: já com 2 falhas; a próxima cruza o limite (3)
    store.set("enrich", { consecutiveFailures: 2, alerted: false });

    // Act
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "enrich", status: "failed" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 3, alerted: true });
    expect(notify).toHaveBeenCalledExactlyOnceWith({
      routine: "enrich",
      consecutiveFailures: 3,
    });
    expect(await repo.get("enrich")).toEqual({
      consecutiveFailures: 3,
      alerted: true,
    });
  });

  it("Deve não re-alertar em falhas além do limite quando já alertou (sem spam)", async () => {
    // Arrange: já passou do limite e já alertou
    store.set("ingest", { consecutiveFailures: 3, alerted: true });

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

  it("Deve re-tentar o alerta na falha seguinte quando a entrega anterior falhou", async () => {
    // Arrange: streak no limite, ainda não marcada como alertada (entrega falhou
    // antes), e a notificação volta a falhar agora.
    store.set("ingest", { consecutiveFailures: 3, alerted: false });
    notify.mockRejectedValueOnce(new Error("push down"));

    // Act + Assert: a primeira tentativa propaga o erro sem marcar alerted
    await expect(
      recordRoutineRun(
        repo,
        notify,
        { routine: "ingest", status: "failed" },
        3,
      ),
    ).rejects.toThrow("push down");
    expect(await repo.get("ingest")).toEqual({
      consecutiveFailures: 4,
      alerted: false,
    });

    // Act: a falha seguinte ainda dispara o alerta (não foi perdido)
    const outcome = await recordRoutineRun(
      repo,
      notify,
      { routine: "ingest", status: "failed" },
      3,
    );

    // Assert
    expect(outcome.alerted).toBe(true);
    expect(await repo.get("ingest")).toEqual({
      consecutiveFailures: 5,
      alerted: true,
    });
  });

  it("Deve usar o limite padrão (3) quando não informado", async () => {
    // Arrange
    store.set("ingest", { consecutiveFailures: 2, alerted: false });

    // Act
    const outcome = await recordRoutineRun(repo, notify, {
      routine: "ingest",
      status: "failed",
    });

    // Assert
    expect(outcome.alerted).toBe(true);
  });
});
