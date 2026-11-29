import { describe, expect, it } from "vitest";
import { buildRobotsTxt } from "@/lib/content/robots-txt";

describe("Dado o robots.txt", () => {
  it("Deve declarar Content Signals e manter Allow e Sitemap", () => {
    const text = buildRobotsTxt("https://blog.kalleopinheiro.com.br");

    expect(text).toContain("User-Agent: *");
    expect(text).toContain(
      "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    );
    expect(text).toContain("Allow: /");
    expect(text).toContain(
      "Sitemap: https://blog.kalleopinheiro.com.br/sitemap.xml",
    );
    expect(text).not.toContain("rascunho");
    expect(text).not.toContain("Disallow");
  });
});
