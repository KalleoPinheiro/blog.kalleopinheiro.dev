import { describe, expect, it } from "vitest";
import { discardCspReport, securityHeaders } from "@/lib/security-headers";

const byKey = (key: string) =>
  securityHeaders.find((header) => header.key === key)?.value;

describe("Dado o securityHeaders", () => {
  it("Deve negar enquadramento em iframe (clickjacking)", () => {
    expect(byKey("X-Frame-Options")).toBe("DENY");
  });

  it("Deve impedir sniffing de MIME type", () => {
    expect(byKey("X-Content-Type-Options")).toBe("nosniff");
  });

  it("Deve forçar HTTPS via HSTS com includeSubDomains", () => {
    const hsts = byKey("Strict-Transport-Security");
    expect(hsts).toContain("max-age=");
    expect(hsts).toContain("includeSubDomains");
  });

  it("Deve restringir o Referrer-Policy a strict-origin-when-cross-origin", () => {
    expect(byKey("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("Deve definir uma Permissions-Policy restritiva", () => {
    expect(byKey("Permissions-Policy")).toBeDefined();
  });

  it("Deve expor cada header como par key/value não vazio", () => {
    for (const header of securityHeaders) {
      expect(header.key.length).toBeGreaterThan(0);
      expect(header.value.length).toBeGreaterThan(0);
    }
  });

  it("Deve manter o CSP em Report-Only e reportar para a própria origem", () => {
    const csp = byKey("Content-Security-Policy-Report-Only");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("img-src 'self' data: https:");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("report-uri /csp-report");
    expect(csp).toContain("report-to csp-endpoint");
    expect(byKey("Reporting-Endpoints")).toBe('csp-endpoint="/csp-report"');
    expect(byKey("Content-Security-Policy")).toBeUndefined();
    expect(discardCspReport().status).toBe(204);
  });
});
