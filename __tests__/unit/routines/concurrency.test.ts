import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "../../../routines/lib/concurrency";

/** Resolves on the next microtask tick, letting other workers advance. */
function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("Dado o mapWithConcurrency", () => {
  it("Deve processar todos os itens quando não há shouldStop", async () => {
    // Arrange
    const items = [1, 2, 3, 4];
    const processed: number[] = [];

    // Act
    await mapWithConcurrency(items, 2, async (item) => {
      await tick();
      processed.push(item);
    });

    // Assert
    expect(processed.sort()).toEqual([1, 2, 3, 4]);
  });

  it("Deve manter no máximo K itens em voo simultaneamente", async () => {
    // Arrange
    const items = Array.from({ length: 6 }, (_, i) => i);
    let inFlight = 0;
    let maxInFlight = 0;

    // Act
    await mapWithConcurrency(items, 3, async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await tick();
      inFlight -= 1;
    });

    // Assert
    expect(maxInFlight).toBeLessThanOrEqual(3);
    expect(maxInFlight).toBeGreaterThan(1);
  });

  it("Deve não iniciar novas tarefas quando shouldStop já é true na entrada", async () => {
    // Arrange
    const items = [1, 2, 3];
    const fn = async () => {};

    // Act
    let calls = 0;
    await mapWithConcurrency(
      items,
      2,
      async (item) => {
        calls += 1;
        await fn();
        void item;
      },
      () => true,
    );

    // Assert
    expect(calls).toBe(0);
  });

  it("Deve parar de iniciar tarefas assim que shouldStop vira true no meio", async () => {
    // Arrange: concurrency 1 makes this deterministic — one item at a time.
    const items = [1, 2, 3, 4, 5];
    let stop = false;
    const processed: number[] = [];

    // Act: stop after the 2nd item completes.
    await mapWithConcurrency(
      items,
      1,
      async (item) => {
        processed.push(item);
        if (processed.length === 2) {
          stop = true;
        }
      },
      () => stop,
    );

    // Assert
    expect(processed).toEqual([1, 2]);
  });

  it("Deve lidar com uma lista vazia sem erro", async () => {
    // Act & Assert
    await expect(
      mapWithConcurrency([], 3, async () => {}),
    ).resolves.toBeUndefined();
  });

  it("Deve processar todos os itens mesmo quando limit é 0", async () => {
    // Arrange
    const items = [1, 2, 3];
    const processed: number[] = [];

    // Act
    await mapWithConcurrency(items, 0, async (item) => {
      processed.push(item);
    });

    // Assert
    expect(processed.sort()).toEqual([1, 2, 3]);
  });

  it("Deve processar todos os itens mesmo quando limit é negativo", async () => {
    // Arrange
    const items = [1, 2, 3];
    const processed: number[] = [];

    // Act
    await mapWithConcurrency(items, -1, async (item) => {
      processed.push(item);
    });

    // Assert
    expect(processed.sort()).toEqual([1, 2, 3]);
  });

  it("Deve limitar o número de workers ao tamanho da lista", async () => {
    // Arrange
    const items = [1, 2];
    let started = 0;

    // Act
    await mapWithConcurrency(items, 10, async () => {
      started += 1;
      await tick();
    });

    // Assert
    expect(started).toBe(2);
  });
});
