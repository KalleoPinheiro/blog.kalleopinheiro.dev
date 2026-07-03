import type { Post } from "../domain/post.types";

export interface TagSummary {
  /** Canonical display name — the first casing seen across the posts. */
  readonly tag: string;
  /** Lowercased identifier used in /tags/[tag] URLs. */
  readonly slug: string;
  readonly count: number;
}

export interface TagFilterResult {
  /** Canonical tag name matching the slug, or undefined when nothing matches. */
  readonly tag: string | undefined;
  readonly posts: Post[];
}

/**
 * Aggregates every tag across the given posts, deduplicating
 * case-insensitively (the first casing seen wins) and sorting by post count
 * descending, then alphabetically.
 */
export function summarizeTags(posts: Post[]): TagSummary[] {
  const byslug = new Map<string, { tag: string; count: number }>();

  for (const post of posts) {
    for (const tag of post.tags) {
      const slug = tag.toLowerCase();
      const entry = byslug.get(slug);
      if (entry) {
        byslug.set(slug, { tag: entry.tag, count: entry.count + 1 });
      } else {
        byslug.set(slug, { tag, count: 1 });
      }
    }
  }

  return [...byslug.entries()]
    .map(([slug, { tag, count }]) => ({ tag, slug, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Filters posts whose tags match the given URL slug, case-insensitively.
 * The slug may be percent-encoded (it comes from a dynamic route param);
 * a malformed encoding yields an empty result instead of throwing.
 */
export function filterPostsByTagSlug(
  posts: Post[],
  slug: string,
): TagFilterResult {
  const decoded = safeDecode(slug);
  if (decoded === undefined) return { tag: undefined, posts: [] };

  const wanted = decoded.toLowerCase();
  const matching = posts.filter((post) =>
    post.tags.some((tag) => tag.toLowerCase() === wanted),
  );
  const tag = matching
    .flatMap((post) => post.tags)
    .find((candidate) => candidate.toLowerCase() === wanted);

  return { tag, posts: matching };
}

function safeDecode(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}
