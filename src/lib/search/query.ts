import MiniSearch from "minisearch";
import type { SearchDocument } from "./documents";
import { foldAccents } from "./text";

export interface SearchHit {
  readonly slug: string;
  readonly title: string;
  readonly href: string;
  readonly summary: string;
  readonly tags: readonly string[];
}

function index(
  documents: readonly SearchDocument[],
): MiniSearch<SearchDocument> {
  const mini = new MiniSearch<SearchDocument>({
    idField: "slug",
    fields: ["title", "summary", "tagText", "body"],
    storeFields: ["slug", "title", "href", "summary", "tags"],
    processTerm: (term) => {
      const folded = foldAccents(term);
      return folded.length > 1 ? folded : null;
    },
    searchOptions: {
      prefix: true,
      combineWith: "AND",
    },
  });
  mini.addAll(
    documents.map((document) => ({
      ...document,
      tagText: document.tags.join(" "),
    })),
  );
  return mini;
}

export function searchDocuments(
  documents: readonly SearchDocument[],
  query: string,
): SearchHit[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  return index(documents)
    .search(trimmed)
    .map((result) => ({
      slug: String(result.slug),
      title: String(result.title),
      href: String(result.href),
      summary: String(result.summary),
      tags: result.tags as readonly string[],
    }));
}
