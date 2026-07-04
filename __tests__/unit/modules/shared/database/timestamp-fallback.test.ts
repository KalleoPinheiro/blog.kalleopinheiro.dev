import { describe, expect, it } from "vitest";
import { logMissingTimestamp } from "@/modules/shared/database/timestamp-fallback";

describe("Dado o logMissingTimestamp", () => {
  it("Deve retornar um ISO string válido", () => {
    const result = logMissingTimestamp("Post", "123", "createdAt");
    expect(typeof result).toBe("string");
    expect(() => new Date(result)).not.toThrow();
    expect(new Date(result).toISOString()).toBe(result);
  });

  it("Deve retornar timestamp mais recente que o atual", () => {
    const before = new Date();
    const result = logMissingTimestamp("Draft", "456", "updatedAt");
    const after = new Date();
    const resultDate = new Date(result);

    expect(resultDate.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(resultDate.getTime()).toBeLessThanOrEqual(after.getTime());
  });

  it("Deve fazer log e retornar fallback para entityName, entityId e fieldName", () => {
    // This test verifies the function is called with different parameter combinations
    // and each returns a valid ISO timestamp fallback
    const result1 = logMissingTimestamp("Draft", "456", "updatedAt");
    const result2 = logMissingTimestamp("Post", "789", "createdAt");
    const result3 = logMissingTimestamp("RawItem", "101", "publishedAt");

    expect(result1).toBeTruthy();
    expect(result2).toBeTruthy();
    expect(result3).toBeTruthy();

    // All should be valid ISO strings
    expect(new Date(result1).toISOString()).toBe(result1);
    expect(new Date(result2).toISOString()).toBe(result2);
    expect(new Date(result3).toISOString()).toBe(result3);
  });
});
