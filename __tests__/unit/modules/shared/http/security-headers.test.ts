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
});
