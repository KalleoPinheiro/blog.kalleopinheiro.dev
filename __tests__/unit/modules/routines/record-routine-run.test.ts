// @vitest-environment node
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { getRoutineHealthRepository } from "@/modules/routines/data/routine-health.repository";
import {
  type RoutineFailureNotifier,
  recordRoutineRun,
} from "@/modules/routines/health/record-routine-run";
import type { RoutineName } from "@/modules/routines/health/routine-run.schema";
import { truncateAllTables } from "../../../setup/test-db";

/** Drives the repository's public API to a given state (no raw store). */
async function seedState(
  routine: RoutineName,
  consecutiveFailures: number,
  alerted: boolean,
): Promise<void> {
  const repo = getRoutineHealthRepository();
  for (let i = 0; i < consecutiveFailures; i++) {
    await repo.recordFailure(routine);
  }
  if (alerted) {
    await repo.markAlerted(routine);
  }
}

describe("Dado o recordRoutineRun", () => {
  let notify: Mock<RoutineFailureNotifier>;

  beforeEach(async () => {
    await truncateAllTables();
    notify = vi.fn<RoutineFailureNotifier>();
  });

  it("Deve zerar a streak e não alertar quando o run é 'ok'", async () => {
    // Arrange
    await seedState("ingest", 2, true);

    // Act
    const outcome = await recordRoutineRun(
      getRoutineHealthRepository(),
      notify,
      { routine: "ingest", status: "ok" },
      3,
    );

    // Assert
    expect(outcome).toEqual({ consecutiveFailures: 0, alerted: false });
    expect(await getRoutineHealthRepository().get("ingest")).toEqual({
      consecutiveFailures: 0,
      alerted: false,
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it("Deve incrementar sem alertar quando ainda está abaixo do limite", async () => {
    // Arrange / Act
    const outcome = await recordRoutineRun(
      getRoutineHealthRepository(),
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
    await seedState("enrich", 2, false);

    // Act
    const outcome = await recordRoutineRun(
      getRoutineHealthRepository(),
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
    expect(await getRoutineHealthRepository().get("enrich")).toEqual({
      consecutiveFailures: 3,
      alerted: true,
    });
  });

  it("Deve não re-alertar em falhas além do limite quando já alertou (sem spam)", async () => {
    // Arrange: já passou do limite e já alertou
    await seedState("ingest", 3, true);

    // Act
    const outcome = await recordRoutineRun(
      getRoutineHealthRepository(),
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
    await seedState("ingest", 3, false);
    notify.mockRejectedValueOnce(new Error("push down"));

    // Act + Assert: a primeira tentativa propaga o erro sem marcar alerted
    await expect(
      recordRoutineRun(
        getRoutineHealthRepository(),
        notify,
        { routine: "ingest", status: "failed" },
        3,
      ),
    ).rejects.toThrow("push down");
    expect(await getRoutineHealthRepository().get("ingest")).toEqual({
      consecutiveFailures: 4,
      alerted: false,
    });

    // Act: a falha seguinte ainda dispara o alerta (não foi perdido)
    const outcome = await recordRoutineRun(
      getRoutineHealthRepository(),
      notify,
      { routine: "ingest", status: "failed" },
      3,
    );

    // Assert
    expect(outcome.alerted).toBe(true);
    expect(await getRoutineHealthRepository().get("ingest")).toEqual({
      consecutiveFailures: 5,
      alerted: true,
    });
  });

  it("Deve usar o limite padrão (3) quando não informado", async () => {
    // Arrange
    await seedState("ingest", 2, false);

    // Act
    const outcome = await recordRoutineRun(
      getRoutineHealthRepository(),
      notify,
      {
        routine: "ingest",
        status: "failed",
      },
    );

    // Assert
    expect(outcome.alerted).toBe(true);
  });
});
