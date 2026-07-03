import { describe, expect, it, vi } from "vitest";
import { createBudgetStop } from "../../../routines/lib/budget-stop";
import type { RoutineLogger } from "../../../routines/lib/run-ingest";

function noopLogger(): RoutineLogger {
  return { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

describe("Dado o createBudgetStop", () => {
  it("Deve retornar false quando não há budget", () => {
    // Arrange
    const { shouldStop, wasExhausted } = createBudgetStop({
      budget: undefined,
      logger: noopLogger(),
      label: "test",
      unit: "item(s)",
      getProcessed: () => 0,
    });

    // Act & Assert
    expect(shouldStop()).toBe(false);
    expect(wasExhausted()).toBe(false);
  });

  it("Deve retornar false enquanto o budget não está esgotado", () => {
    // Arrange
    const budget = { isExhausted: () => false };
    const { shouldStop, wasExhausted } = createBudgetStop({
      budget,
      logger: noopLogger(),
      label: "test",
      unit: "item(s)",
      getProcessed: () => 0,
    });

    // Act & Assert
    expect(shouldStop()).toBe(false);
    expect(wasExhausted()).toBe(false);
  });

  it("Deve retornar true e logar uma vez quando o budget esgota", () => {
    // Arrange
    const budget = { isExhausted: () => true };
    const logger = noopLogger();
    const { shouldStop, wasExhausted } = createBudgetStop({
      budget,
      logger,
      label: "enrich",
      unit: "proposal(s)",
      getProcessed: () => 3,
    });

    // Act
    const first = shouldStop();
    const second = shouldStop();

    // Assert
    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(wasExhausted()).toBe(true);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      "[enrich] token budget exhausted after 3 proposal(s); stopping",
    );
  });
});
