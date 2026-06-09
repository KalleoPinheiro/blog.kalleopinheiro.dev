import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireBearerToken } from "@/modules/auth/services/routine-auth";

const KEY = "a-very-long-random-routines-key-0123456789";

function requestWith(authorization?: string): Request {
  return new Request("https://blog.dev/api/routines/raw-items", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

describe("Dado o requireBearerToken", () => {
  beforeEach(() => {
    vi.stubEnv("ROUTINES_API_KEY", KEY);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("Deve aceitar quando o Bearer token confere", () => {
    expect(requireBearerToken(requestWith(`Bearer ${KEY}`))).toBe(true);
  });

  it("Deve rejeitar quando o token está errado", () => {
    expect(requireBearerToken(requestWith("Bearer wrong-token"))).toBe(false);
  });

  it("Deve rejeitar quando falta o header Authorization", () => {
    expect(requireBearerToken(requestWith())).toBe(false);
  });

  it("Deve rejeitar quando o esquema não é Bearer", () => {
    expect(requireBearerToken(requestWith(`Basic ${KEY}`))).toBe(false);
  });

  it("Deve rejeitar quando ROUTINES_API_KEY não está configurada", () => {
    vi.stubEnv("ROUTINES_API_KEY", "");
    expect(requireBearerToken(requestWith(`Bearer ${KEY}`))).toBe(false);
  });
});
