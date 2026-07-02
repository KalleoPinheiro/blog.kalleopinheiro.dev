import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "@/modules/shared/http/origin-check";

function request(headers: Record<string, string>): Request {
  return new Request("https://blog.dev/api/push/subscribe", {
    method: "POST",
    headers,
  });
}

describe("Dado o isSameOriginRequest", () => {
  it("Deve aceitar quando Origin bate com Host", () => {
    expect(
      isSameOriginRequest(
        request({ origin: "https://blog.dev", host: "blog.dev" }),
      ),
    ).toBe(true);
  });

  it("Deve rejeitar quando Origin não bate com Host (cross-site)", () => {
    expect(
      isSameOriginRequest(
        request({ origin: "https://evil.dev", host: "blog.dev" }),
      ),
    ).toBe(false);
  });

  it("Deve rejeitar quando Origin é malformado", () => {
    expect(
      isSameOriginRequest(request({ origin: "not-a-url", host: "blog.dev" })),
    ).toBe(false);
  });

  it("Deve aceitar via Sec-Fetch-Site quando Origin está ausente", () => {
    expect(
      isSameOriginRequest(
        request({ "sec-fetch-site": "same-origin", host: "blog.dev" }),
      ),
    ).toBe(true);
  });

  it("Deve rejeitar quando nem Origin nem Sec-Fetch-Site same-origin estão presentes (fail closed)", () => {
    expect(isSameOriginRequest(request({ host: "blog.dev" }))).toBe(false);
  });

  it("Deve rejeitar quando Sec-Fetch-Site indica cross-site", () => {
    expect(
      isSameOriginRequest(
        request({ "sec-fetch-site": "cross-site", host: "blog.dev" }),
      ),
    ).toBe(false);
  });
});
