import { describe, expect, it, vi } from "vitest";
import {
  ARTICLE_TEXT_MAX_CHARS,
  fetchArticleContent,
} from "../../../routines/lib/article-content";

const URL = "https://example.com/artigo";

/** A realistic article page the extractor can read. */
const ARTICLE_HTML = `<!doctype html>
<html lang="pt-BR">
  <head>
    <title>IA na borda</title>
    <meta name="description" content="Como rodar modelos na edge." />
  </head>
  <body>
    <nav>menu que não é conteúdo</nav>
    <article>
      <h1>IA na borda</h1>
      <p>Rodar modelos perto do usuário reduz latência e custo de rede.</p>
      <p>Este artigo explica os principais trade-offs dessa arquitetura,
      cobrindo hardware, quantização e observabilidade em produção, com
      exemplos concretos de sistemas reais que adotaram a abordagem.</p>
      <p>Também discute quando NÃO usar edge: cargas com contexto grande
      e modelos que não cabem no dispositivo continuam melhor no data
      center, e a decisão deve ser guiada por medição, não por moda.</p>
    </article>
  </body>
</html>`;

describe("Dado o fetchArticleContent (spec 008 §5)", () => {
  it("Deve extrair o texto legível do artigo como texto puro", async () => {
    // Arrange
    const fetchHtml = vi.fn().mockResolvedValue(ARTICLE_HTML);

    // Act
    const content = await fetchArticleContent(URL, fetchHtml);

    // Assert
    expect(fetchHtml).toHaveBeenCalledWith(URL);
    expect(content).not.toBeNull();
    expect(content?.text).toContain("reduz latência");
    expect(content?.text).not.toContain("<p>");
    expect(content?.truncated).toBe(false);
  });

  it("Deve truncar no limite e sinalizar truncated", async () => {
    // Arrange: an article body longer than the (overridden) cap.
    const longParagraph = `<p>${"palavra ".repeat(200)}</p>`;
    const html = ARTICLE_HTML.replace(
      "</article>",
      `${longParagraph}</article>`,
    );
    const fetchHtml = vi.fn().mockResolvedValue(html);
    const maxChars = 100;

    // Act
    const content = await fetchArticleContent(URL, fetchHtml, maxChars);

    // Assert
    expect(content?.truncated).toBe(true);
    expect(content?.text.length).toBe(maxChars);
  });

  it("Deve retornar null (sem lançar) quando o fetch rejeita", async () => {
    // Arrange
    const fetchHtml = vi.fn().mockRejectedValue(new Error("timeout"));

    // Act & Assert
    await expect(fetchArticleContent(URL, fetchHtml)).resolves.toBeNull();
  });

  it("Deve retornar null quando o conteúdo não é um artigo extraível", async () => {
    // Arrange: no readable article body (e.g. a paywall shell / plain text).
    const fetchHtml = vi.fn().mockResolvedValue("apenas texto sem html");

    // Act & Assert
    await expect(fetchArticleContent(URL, fetchHtml)).resolves.toBeNull();
  });

  it("Deve expor um limite padrão positivo", () => {
    // Arrange / Act / Assert
    expect(ARTICLE_TEXT_MAX_CHARS).toBeGreaterThan(0);
  });
});
