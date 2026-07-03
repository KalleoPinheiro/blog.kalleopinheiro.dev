import { describe, expect, it } from "vitest";
import { securityHeaders } from "@/modules/shared/http/security-headers";

const byKey = (key: string) =>
  securityHeaders.find((header) => header.key === key)?.value;

describe("Dado o securityHeaders", () => {
  it("Deve negar enquadramento em iframe (clickjacking)", () => {
    // Assert
    expect(byKey("X-Frame-Options")).toBe("DENY");
  });

  it("Deve impedir sniffing de MIME type", () => {
    // Assert
    expect(byKey("X-Content-Type-Options")).toBe("nosniff");
  });

  it("Deve forçar HTTPS via HSTS com includeSubDomains", () => {
    // Act
    const hsts = byKey("Strict-Transport-Security");

    // Assert
    expect(hsts).toContain("max-age=");
    expect(hsts).toContain("includeSubDomains");
  });

  it("Deve restringir o Referrer-Policy a strict-origin-when-cross-origin", () => {
    // Assert
    expect(byKey("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("Deve definir uma Permissions-Policy restritiva", () => {
    // Assert
    expect(byKey("Permissions-Policy")).toBeDefined();
  });

  it("Deve expor cada header como par key/value não vazio", () => {
    // Assert
    for (const header of securityHeaders) {
      expect(header.key.length).toBeGreaterThan(0);
      expect(header.value.length).toBeGreaterThan(0);
    }
  });

  it("Deve incluir um Content-Security-Policy-Report-Only (S1, Fase 8)", () => {
    // Act
    const csp = byKey("Content-Security-Policy-Report-Only");

    // Assert: Report-Only first (não bloqueia nada) — promover a enforce em
    // deploy separado, depois de validar zero violações.
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("img-src 'self' data: https:");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("report-uri /api/csp-report");
  });

  it("Não deve definir um Content-Security-Policy em modo enforce ainda", () => {
    // Assert: Fase 8 fica em Report-Only até uma validação de zero
    // violações em produção, promovida em deploy separado (spec).
    expect(byKey("Content-Security-Policy")).toBeUndefined();
  });
});
