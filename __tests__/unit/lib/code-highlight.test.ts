import { describe, expect, it } from "vitest";
import { escapeHtml, tokenize } from "@/lib/code-highlight";

describe("Dado o escapeHtml", () => {
  it("Deve escapar os caracteres que abrem markup", () => {
    // Arrange & Act
    const result = escapeHtml('<script>alert("x") & co</script>');

    // Assert
    expect(result).not.toContain("<script>");
    expect(result).toContain("&lt;script&gt;");
    expect(result).toContain("&amp;");
  });
});

describe("Dado o tokenize", () => {
  it("Deve marcar palavras-chave da linguagem", () => {
    // Arrange & Act
    const result = tokenize("const x = 1;");

    // Assert
    expect(result).toContain('<span class="tok-key">const</span>');
  });

  it("Deve marcar strings", () => {
    // Arrange & Act
    const result = tokenize("const s = 'oi';");

    // Assert
    expect(result).toContain('<span class="tok-str">');
  });

  it("Deve marcar números", () => {
    // Arrange & Act
    const result = tokenize("const n = 42;");

    // Assert
    expect(result).toContain('<span class="tok-num">42</span>');
  });

  it("Deve marcar comentários de linha", () => {
    // Arrange & Act
    const result = tokenize("// um comentário");

    // Assert
    expect(result).toContain('<span class="tok-com">');
  });

  it("Deve marcar chamadas de função", () => {
    // Arrange & Act
    const result = tokenize("render(algo)");

    // Assert
    expect(result).toContain('<span class="tok-fn">render</span>');
  });

  it("Deve marcar tags JSX", () => {
    // Arrange & Act
    const result = tokenize("<Header />");

    // Assert
    expect(result).toContain('<span class="tok-tag">Header</span>');
  });

  it("Deve escapar a entrada antes de tokenizar", () => {
    // Arrange & Act — a saída vai para dangerouslySetInnerHTML, então o
    // escape é a fronteira de segurança do componente.
    const result = tokenize('<img src=x onerror="alert(1)">');

    // Assert
    expect(result).not.toContain("<img");
  });

  it("Deve devolver um espaço não separável para linha vazia", () => {
    // Arrange & Act — sem isso a linha em branco colapsa e o gutter
    // desalinha da numeração.
    const result = tokenize("");

    // Assert
    expect(result).toBe("&nbsp;");
  });
});
