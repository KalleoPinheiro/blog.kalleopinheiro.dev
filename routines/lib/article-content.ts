import { extractFromHtml } from "@extractus/article-extractor";

/**
 * Cap on the article text handed to the model (spec 008 §5): enough for a
 * faithful retelling of a long post while bounding the enrich token spend.
 */
export const ARTICLE_TEXT_MAX_CHARS = 30_000;

/** Readable article text extracted from a source URL (spec 008 §5). */
export interface ArticleContent {
  /** Plain text of the article body, capped at the `maxChars` limit. */
  readonly text: string;
  /** True when the extracted text was cut at the limit. */
  readonly truncated: boolean;
}

/** Fetches a URL's raw HTML; injected so extraction stays unit-testable. */
export type HtmlFetcher = (url: string) => Promise<string>;

/**
 * Converts extracted article HTML to plain text: block boundaries become
 * newlines, tags are stripped, the few entities that survive extraction are
 * decoded, and whitespace runs collapse. Deliberately minimal — the output
 * feeds a language model, not a renderer.
 */
function htmlToPlainText(html: string): string {
  return html
    .replace(/<\s*(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/**
 * Fetches and extracts the readable text of a source article (spec 008 §5).
 * Best-effort and never throws: any failure — network/timeout, non-HTML
 * content, a paywall page the extractor cannot read — yields `null`, and the
 * enrich routine then writes from the proposal alone. The network call is
 * injected (`fetchHtml`) so the extraction mapping is unit-tested offline,
 * mirroring `rss-source.ts`.
 */
export async function fetchArticleContent(
  url: string,
  fetchHtml: HtmlFetcher,
  maxChars: number = ARTICLE_TEXT_MAX_CHARS,
): Promise<ArticleContent | null> {
  try {
    const html = await fetchHtml(url);
    const article = await extractFromHtml(html, url);
    if (!article?.content) {
      return null;
    }
    const text = htmlToPlainText(article.content);
    if (text.length === 0) {
      return null;
    }
    const truncated = text.length > maxChars;
    return { text: truncated ? text.slice(0, maxChars) : text, truncated };
  } catch {
    return null;
  }
}
