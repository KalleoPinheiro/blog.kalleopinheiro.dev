import { describe, expect, it } from "vitest";
import { canonicalizeSourceUrl } from "@/modules/curation/domain/canonicalize-source-url";

describe("Dado o canonicalizeSourceUrl", () => {
  it("Deve baixar o caso do scheme e do host quando vêm em maiúsculas", () => {
    expect(canonicalizeSourceUrl("HTTP://Example.COM/Path")).toBe(
      "http://example.com/Path",
    );
  });

  it("Deve lançar quando o scheme não é http/https", () => {
    expect(() => canonicalizeSourceUrl("ftp://example.com/x")).toThrow(
      /unsupported scheme/,
    );
  });

  it("Deve remover a porta padrão e manter portas não padrão", () => {
    expect(canonicalizeSourceUrl("http://example.com:80/a")).toBe(
      "http://example.com/a",
    );
    expect(canonicalizeSourceUrl("https://example.com:443/a")).toBe(
      "https://example.com/a",
    );
    expect(canonicalizeSourceUrl("http://example.com:8080/a")).toBe(
      "http://example.com:8080/a",
    );
  });

  it("Deve remover o fragmento", () => {
    expect(canonicalizeSourceUrl("https://example.com/a#secao")).toBe(
      "https://example.com/a",
    );
  });

  it("Deve remover uma barra final, exceto na raiz", () => {
    expect(canonicalizeSourceUrl("https://example.com/a/")).toBe(
      "https://example.com/a",
    );
    expect(canonicalizeSourceUrl("https://example.com/")).toBe(
      "https://example.com/",
    );
  });

  it("Deve decodificar caracteres unreserved e manter hex maiúsculo nos reservados", () => {
    expect(canonicalizeSourceUrl("https://example.com/%7Euser")).toBe(
      "https://example.com/~user",
    );
    expect(canonicalizeSourceUrl("https://example.com/a%2fb")).toBe(
      "https://example.com/a%2Fb",
    );
  });

  it("Deve remover params de tracking e ordenar os restantes", () => {
    expect(
      canonicalizeSourceUrl(
        "https://example.com/a?utm_source=x&b=2&a=1&gclid=z&mc_cid=q",
      ),
    ).toBe("https://example.com/a?a=1&b=2");
  });

  it("Deve remover a query inteira e o '?' quando só há params de tracking", () => {
    // Arrange
    const input = "https://example.com/a?utm_source=x&gclid=z";

    // Act
    const result = canonicalizeSourceUrl(input);

    // Assert
    expect(result).toBe("https://example.com/a");
  });

  it("Deve produzir a mesma chave para variações equivalentes (determinismo)", () => {
    const a = canonicalizeSourceUrl("https://Example.com/a/?b=2&a=1#x");
    const b = canonicalizeSourceUrl("https://example.com/a?a=1&b=2");
    expect(a).toBe(b);
  });
});
