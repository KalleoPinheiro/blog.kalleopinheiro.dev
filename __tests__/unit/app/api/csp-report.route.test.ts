import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/shared/logging/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { POST } from "@/app/api/csp-report/route";
import { logger } from "@/modules/shared/logging/logger";

const warnMock = vi.mocked(logger.warn);

function request(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://blog.dev/api/csp-report", {
    method: "POST",
    headers: { "content-type": "application/csp-report", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  warnMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Dado o endpoint POST /api/csp-report", () => {
  it("Deve responder 204 e logar o relatório quando o corpo é válido", async () => {
    // Arrange
    const report = {
      "csp-report": {
        "document-uri": "https://blog.dev/",
        "violated-directive": "script-src",
      },
    };

    // Act
    const response = await POST(request(report));

    // Assert
    expect(response.status).toBe(204);
    expect(warnMock).toHaveBeenCalledTimes(1);
    expect(warnMock.mock.calls[0]?.[0]).toMatchObject({
      scope: "csp-report",
      report,
    });
  });

  it("Deve responder 204 mesmo com corpo malformado, sem lançar", async () => {
    // Act
    const response = await POST(
      new Request("https://blog.dev/api/csp-report", {
        method: "POST",
        headers: { "content-type": "application/csp-report" },
        body: "not json",
      }),
    );

    // Assert
    expect(response.status).toBe(204);
    expect(warnMock).not.toHaveBeenCalled();
  });

  it("Deve responder 413 quando o corpo excede o limite de tamanho", async () => {
    // Arrange
    const bigBody = JSON.stringify({
      "csp-report": { pad: "x".repeat(2_000_000) },
    });

    // Act
    const response = await POST(
      new Request("https://blog.dev/api/csp-report", {
        method: "POST",
        headers: {
          "content-type": "application/csp-report",
          "content-length": String(bigBody.length),
        },
        body: bigBody,
      }),
    );

    // Assert
    expect(response.status).toBe(413);
  });
});
