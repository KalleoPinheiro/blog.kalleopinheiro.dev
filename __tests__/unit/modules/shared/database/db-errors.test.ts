import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "@/modules/shared/database/db-errors";

describe("Dado o isUniqueViolation", () => {
  it("Deve ser true para um erro com code 23505 (unique_violation)", () => {
    const error = Object.assign(new Error("duplicate key"), { code: "23505" });
    expect(isUniqueViolation(error)).toBe(true);
  });

  it("Deve ser false para outro SQLSTATE", () => {
    const error = Object.assign(new Error("not null"), { code: "23502" });
    expect(isUniqueViolation(error)).toBe(false);
  });

  it("Deve ser false para um Error comum sem code", () => {
    expect(isUniqueViolation(new Error("boom"))).toBe(false);
  });

  it("Deve ser false para valores não-objeto (null, string)", () => {
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation("23505")).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});
