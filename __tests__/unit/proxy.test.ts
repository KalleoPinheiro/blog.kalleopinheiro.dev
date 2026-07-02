import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/services/jwt", () => ({
  verifySession: vi.fn(),
}));

import { SESSION_COOKIE_NAME } from "@/modules/auth/services/constants";
import { verifySession } from "@/modules/auth/services/jwt";
import { proxy } from "../../proxy";

const verifyMock = vi.mocked(verifySession);

const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

function adminRequest(token?: string, dest = "document"): NextRequest {
  const request = new NextRequest("https://app.test/admin/curation", {
    headers: { "sec-fetch-dest": dest },
  });
  if (token) {
    request.cookies.set(SESSION_COOKIE_NAME, token);
  }
  return request;
}

beforeEach(() => {
  verifyMock.mockReset();
});

describe("Dado o proxy de /admin", () => {
  it("Deve seguir (next) quando a sessão é admin", async () => {
    // Arrange
    verifyMock.mockResolvedValue(adminClaims);

    // Act
    const response = await proxy(adminRequest("token"));

    // Assert: NextResponse.next() carries no redirect Location
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("Deve seguir (next) sem checar a sessão quando não é navegação de documento", async () => {
    // Arrange: a Server Action POST / RSC fetch carries sec-fetch-dest != document

    // Act
    const response = await proxy(adminRequest(undefined, "empty"));

    // Assert: passes through untouched, verifySession never runs
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it("Deve redirecionar para /login quando não há cookie de sessão", async () => {
    // Act
    const response = await proxy(adminRequest());

    // Assert
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login");
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it("Deve redirecionar para /login quando o token é inválido", async () => {
    // Arrange
    verifyMock.mockResolvedValue(null);

    // Act
    const response = await proxy(adminRequest("bad-token"));

    // Assert
    expect(response.headers.get("location")).toContain("/login");
  });

  // A "valid session but non-admin role" case is intentionally not tested: the
  // single role is "admin" (ROLES) and verifySession validates the payload
  // against sessionClaimsSchema, so it can only ever return admin claims or
  // null. The role check in the proxy is defensive for a future second role.
});
