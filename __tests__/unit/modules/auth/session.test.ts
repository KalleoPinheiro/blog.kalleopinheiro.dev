import { beforeEach, describe, expect, it, vi } from "vitest";

const verifySessionMock = vi.fn();
const cookieGetMock = vi.fn();

vi.mock("@/modules/auth/services/jwt", () => ({
  verifySession: (...args: unknown[]) => verifySessionMock(...args),
  signSession: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: cookieGetMock,
    set: vi.fn(),
    delete: vi.fn(),
  })),
}));

import { requireAdminSession } from "@/modules/auth/services/session";

const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

beforeEach(() => {
  verifySessionMock.mockReset();
  cookieGetMock.mockReset();
});

describe("Dado o requireAdminSession", () => {
  it("Deve retornar as claims quando a sessão é admin", async () => {
    // Arrange
    cookieGetMock.mockReturnValue({ value: "token" });
    verifySessionMock.mockResolvedValue(adminClaims);

    // Act
    const session = await requireAdminSession();

    // Assert
    expect(session).toEqual(adminClaims);
  });

  it("Deve retornar null quando o papel não é admin", async () => {
    // Arrange
    cookieGetMock.mockReturnValue({ value: "token" });
    verifySessionMock.mockResolvedValue({ ...adminClaims, role: "user" });

    // Act
    const session = await requireAdminSession();

    // Assert
    expect(session).toBeNull();
  });

  it("Deve retornar null quando não há cookie de sessão", async () => {
    // Arrange
    cookieGetMock.mockReturnValue(undefined);

    // Act
    const session = await requireAdminSession();

    // Assert
    expect(session).toBeNull();
    expect(verifySessionMock).not.toHaveBeenCalled();
  });
});
