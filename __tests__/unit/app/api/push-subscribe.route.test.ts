import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/services/session", () => ({
  requireApiSession: vi.fn(),
}));

import { POST } from "@/app/api/push/subscribe/route";
import { requireApiSession } from "@/modules/auth/services/session";
import { getDatabase } from "@/modules/shared/database/in-memory-database";

const sessionMock = vi.mocked(requireApiSession);

const adminClaims = {
  sub: "11111111-1111-4111-8111-111111111111",
  email: "admin@blog.dev",
  name: "Admin",
  role: "admin" as const,
};

const validBody = {
  endpoint: "https://push.example.com/abc",
  p256dh: "p256dh-key",
  auth: "auth-secret",
};

function jsonRequest(
  body: unknown,
  userAgent?: string,
  headers: Record<string, string> = {},
): Request {
  const allHeaders: Record<string, string> = {
    "sec-fetch-site": "same-origin",
    ...headers,
  };
  if (userAgent !== undefined) {
    allHeaders["user-agent"] = userAgent;
  }
  return new Request("http://localhost/api/push/subscribe", {
    method: "POST",
    headers: allHeaders,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  sessionMock.mockReset();
  getDatabase().pushSubscriptions.clear();
});

describe("Dado o POST /api/push/subscribe", () => {
  it("Deve responder 401 sem sessão", async () => {
    sessionMock.mockResolvedValue(null);
    expect((await POST(jsonRequest(validBody))).status).toBe(401);
  });

  it("Deve registrar a inscrição com userId da sessão e userAgent do header", async () => {
    // Arrange
    sessionMock.mockResolvedValue(adminClaims);

    // Act
    const response = await POST(jsonRequest(validBody, "Mozilla/5.0"));
    const body = await response.json();

    // Assert
    expect(response.status).toBe(201);
    expect(body.data.userId).toBe(adminClaims.sub);
    expect(body.data.endpoint).toBe(validBody.endpoint);
    expect(body.data.userAgent).toBe("Mozilla/5.0");
    expect(getDatabase().pushSubscriptions.size).toBe(1);
  });

  it("Deve gravar userAgent null quando o header está ausente", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const body = await (await POST(jsonRequest(validBody))).json();
    expect(body.data.userAgent).toBeNull();
  });

  it("Deve fazer upsert (sem duplicar) quando o mesmo endpoint reenvia", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    await POST(jsonRequest(validBody));
    await POST(jsonRequest({ ...validBody, p256dh: "rotated" }));
    expect(getDatabase().pushSubscriptions.size).toBe(1);
  });

  it("Deve responder 400 quando o payload é inválido", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const response = await POST(jsonRequest({ ...validBody, endpoint: "x" }));
    expect(response.status).toBe(400);
  });

  it("Deve responder 400 quando o corpo é JSON malformado", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    expect((await POST(jsonRequest("{not json"))).status).toBe(400);
  });

  it("Deve responder 403 quando a requisição não é same-origin (S3)", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const response = await POST(
      jsonRequest(validBody, undefined, { "sec-fetch-site": "cross-site" }),
    );
    expect(response.status).toBe(403);
  });

  it("Deve ignorar um userId enviado pelo cliente (não confia no corpo)", async () => {
    sessionMock.mockResolvedValue(adminClaims);
    const body = await (
      await POST(
        jsonRequest({
          ...validBody,
          userId: "99999999-9999-4999-8999-999999999999",
        }),
      )
    ).json();
    expect(body.data.userId).toBe(adminClaims.sub);
  });
});
