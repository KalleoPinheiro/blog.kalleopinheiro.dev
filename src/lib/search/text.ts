const MARKDOWN_FENCE = /```[\s\S]*?```/g;
const TAG = /<[^>]+>/g;
const MARKDOWN_MARK = /[#>*_`[\]]/g;

/** Fold pt-BR accents so "configuração" and "configuracao" compare equal. */
export function foldAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Plain-text excerpt of an MDX body, for the client search index. */
export function bodyExcerpt(mdx: string, limit = 700): string {
  const plain = mdx
    .replace(MARKDOWN_FENCE, " ")
    .replace(TAG, " ")
    .replace(MARKDOWN_MARK, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= limit) return plain;
  return `${plain.slice(0, limit).trimEnd()}…`;
}

export interface HighlightPart {
  readonly text: string;
  readonly match: boolean;
}

/** Split text into runs, marking words that fold-match a query term. */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const terms = foldAccents(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 1);
  const tokens = text.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}]+/gu) ?? [text];
  return tokens.map((token) => {
    const word = /[\p{L}\p{N}]/u.test(token);
    const folded = foldAccents(token);
    const match =
      word &&
      terms.some((term) => folded.startsWith(term) || term.startsWith(folded));
    return { text: token, match };
  });
}
