import { describe, expect, it } from "vitest";
import { createTokenBudget, ZERO_USAGE } from "../../../routines/lib/budget";

describe("Dado o orçamento de tokens por run", () => {
  it("Deve acumular input e output quando recebe usages", () => {
    // Arrange
    const budget = createTokenBudget(1000);

    // Act
    budget.add({ inputTokens: 100, outputTokens: 50 });
    budget.add({ inputTokens: 30, outputTokens: 20 });

    // Assert
    expect(budget.usage()).toEqual({ inputTokens: 130, outputTokens: 70 });
    expect(budget.totalTokens()).toBe(200);
  });

  it("Deve reportar esgotado quando atinge ou ultrapassa o teto", () => {
    // Arrange
    const budget = createTokenBudget(150);

    // Act & Assert: below the ceiling
    budget.add({ inputTokens: 100, outputTokens: 40 });
    expect(budget.isExhausted()).toBe(false);

    // Reaching exactly the ceiling counts as exhausted.
    budget.add({ inputTokens: 10, outputTokens: 0 });
    expect(budget.isExhausted()).toBe(true);
  });

  it("Deve tratar teto <= 0 como ilimitado, sem nunca esgotar", () => {
    // Arrange
    const budget = createTokenBudget(0);

    // Act
    budget.add({ inputTokens: 1_000_000, outputTokens: 1_000_000 });

    // Assert
    expect(budget.isExhausted()).toBe(false);
    expect(budget.totalTokens()).toBe(2_000_000);
  });

  it("Deve começar zerado quando nada foi adicionado", () => {
    // Arrange / Act
    const budget = createTokenBudget(100);

    // Assert
    expect(budget.usage()).toEqual(ZERO_USAGE);
    expect(budget.isExhausted()).toBe(false);
  });
});
