import { describe, expect, it, vi } from "vitest";
import {
  logMissingTimestamp,
  toIsoOrFallback,
} from "@/modules/shared/database/timestamp-fallback";

describe("Dado o logMissingTimestamp", () => {
  it("Deve retornar um ISO string válido", () => {
    const mockLogger = { warn: vi.fn() };
    const result = logMissingTimestamp("Post", "123", "createdAt", mockLogger);
    expect(typeof result).toBe("string");
    expect(() => new Date(result)).not.toThrow();
    expect(new Date(result).toISOString()).toBe(result);
  });

  it("Deve chamar logger.warn com os parâmetros corretos", () => {
    const mockLogger = { warn: vi.fn() };
    logMissingTimestamp("Draft", "456", "updatedAt", mockLogger);
    expect(mockLogger.warn).toHaveBeenCalledOnce();
    const call = mockLogger.warn.mock.calls[0];
    expect(call[0]).toMatchObject({
      scope: "database",
      entityName: "Draft",
      entityId: "456",
      field: "updatedAt",
    });
    expect(call[1]).toBe("Missing updatedAt on Draft");
  });

  it("Deve retornar timestamp no intervalo do call", () => {
    const mockLogger = { warn: vi.fn() };
    const before = new Date();
    const result = logMissingTimestamp(
      "RawItem",
      "789",
      "createdAt",
      mockLogger,
    );
    const after = new Date();
    const resultDate = new Date(result);

    expect(resultDate.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(resultDate.getTime()).toBeLessThanOrEqual(after.getTime());
  });
});

describe("Dado o toIsoOrFallback", () => {
  it("Deve retornar toISOString quando a data não é null", () => {
    const date = new Date("2026-07-04T10:30:00Z");
    const result = toIsoOrFallback(date, "Post", "123", "createdAt");
    expect(result).toBe(date.toISOString());
  });

  it("Deve chamar logMissingTimestamp quando a data é null", () => {
    const mockLogger = { warn: vi.fn() };
    toIsoOrFallback(null, "Draft", "456", "updatedAt", mockLogger);
    expect(mockLogger.warn).toHaveBeenCalledOnce();
  });

  it("Deve chamar logMissingTimestamp quando a data é undefined", () => {
    const mockLogger = { warn: vi.fn() };
    toIsoOrFallback(undefined, "RawItem", "789", "publishedAt", mockLogger);
    expect(mockLogger.warn).toHaveBeenCalledOnce();
  });
});
