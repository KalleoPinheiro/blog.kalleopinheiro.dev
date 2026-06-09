import { describe, expect, it } from "vitest";
import { computeRequestFingerprint } from "@/modules/shared/idempotency/request-fingerprint";

const base = {
  method: "POST",
  route: "/api/routines/raw-items",
  payload: { sourceUrl: "https://example.com/a", title: "X" },
  authScope: "routine",
} as const;

describe("Dado o computeRequestFingerprint", () => {
  it("Deve ser determinístico para a mesma entrada", () => {
    // Arrange + Act
    const first = computeRequestFingerprint(base);
    const second = computeRequestFingerprint(base);

    // Assert
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
  });

  it("Deve ignorar a ordem das chaves do payload", () => {
    // Arrange
    const reordered = {
      ...base,
      payload: { title: "X", sourceUrl: "https://example.com/a" },
    };

    // Act
    const result = computeRequestFingerprint(reordered);

    // Assert
    expect(result).toBe(computeRequestFingerprint(base));
  });

  it("Deve diferir quando o método, a rota ou o escopo mudam", () => {
    // Arrange + Act
    const fingerprint = computeRequestFingerprint(base);

    // Assert
    expect(computeRequestFingerprint({ ...base, method: "PUT" })).not.toBe(
      fingerprint,
    );
    expect(
      computeRequestFingerprint({ ...base, route: "/api/routines/drafts" }),
    ).not.toBe(fingerprint);
    expect(computeRequestFingerprint({ ...base, authScope: "admin" })).not.toBe(
      fingerprint,
    );
  });

  it("Deve diferir quando o payload muda", () => {
    // Arrange
    const changed = { ...base, payload: { ...base.payload, title: "Y" } };

    // Act
    const result = computeRequestFingerprint(changed);

    // Assert
    expect(result).not.toBe(computeRequestFingerprint(base));
  });

  it("Deve serializar payloads de array de forma determinística", () => {
    // Arrange
    const input = { ...base, payload: ["b", "a", { z: 1, a: 2 }] };

    // Act + Assert
    expect(computeRequestFingerprint(input)).toBe(
      computeRequestFingerprint(input),
    );
  });

  it("Deve ignorar chaves com valor undefined e tolerar payload undefined", () => {
    // Arrange: { a: 1, b: undefined } deve hashear igual a { a: 1 }
    const withUndefined = { ...base, payload: { a: 1, b: undefined } };
    const withoutUndefined = { ...base, payload: { a: 1 } };

    // Act + Assert
    expect(computeRequestFingerprint(withUndefined)).toBe(
      computeRequestFingerprint(withoutUndefined),
    );
    expect(computeRequestFingerprint({ ...base, payload: undefined })).toMatch(
      /^[0-9a-f]{64}$/,
    );
  });

  it("Deve ordenar chaves nos dois sentidos (comparador estável)", () => {
    // Arrange: ordens opostas das mesmas chaves devem colidir
    const ascending = { ...base, payload: { a: 1, b: 2, c: 3 } };
    const descending = { ...base, payload: { c: 3, b: 2, a: 1 } };

    // Act + Assert
    expect(computeRequestFingerprint(ascending)).toBe(
      computeRequestFingerprint(descending),
    );
  });
});
