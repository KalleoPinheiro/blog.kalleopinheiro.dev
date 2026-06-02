import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/healthcheck/route";

describe("Dado o endpoint GET /api/healthcheck", () => {
  it("Deve responder com status ok e metadados de liveness", async () => {
    // Act
    const response = GET();
    const body = await response.json();

    // Assert
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(typeof body.uptimeSeconds).toBe("number");
    expect(typeof body.timestamp).toBe("string");
  });
});
