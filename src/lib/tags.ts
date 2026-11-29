export interface TagSummary {
  /** Canonical display name — the first casing seen across the posts. */
  readonly tag: string;
  /** Lowercased identifier used in /tags/[tag] URLs. */
  readonly slug: string;
  readonly count: number;
}

export interface TagFilterResult<T> {
  /** Canonical tag name matching the slug, or undefined when nothing matches. */
  readonly tag: string | undefined;
  readonly posts: T[];
}

interface Tagged {
  readonly tags: readonly string[];
}

/**
 * Aggregates every tag across the given posts, deduplicating
 * case-insensitively (the first casing seen wins) and sorting by post count
 * descending, then alphabetically.
 */
export function summarizeTags(posts: readonly Tagged[]): TagSummary[] {
  const bySlug = new Map<string, { tag: string; count: number }>();

  for (const post of posts) {
    for (const tag of post.tags) {
      const slug = tag.toLowerCase();
      const entry = bySlug.get(slug);
      if (entry) {
        bySlug.set(slug, { tag: entry.tag, count: entry.count + 1 });
      } else {
        bySlug.set(slug, { tag, count: 1 });
      }
    }
  }

  return [...bySlug.entries()]
    .map(([slug, { tag, count }]) => ({ tag, slug, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Filters posts whose tags match the given URL slug, case-insensitively.
 * The slug may be percent-encoded; a malformed encoding yields no match.
 */
export function filterPostsByTagSlug<T extends Tagged>(
  posts: readonly T[],
  slug: string,
): TagFilterResult<T> {
  const decoded = safeDecode(slug);
  if (decoded === undefined) return { tag: undefined, posts: [] };

  const wanted = decoded.toLowerCase();
  const matching = posts.filter((post) =>
    post.tags.some((tag) => tag.toLowerCase() === wanted),
  );
  const tag = matching
    .flatMap((post) => post.tags)
    .find((candidate) => candidate.toLowerCase() === wanted);

  return { tag, posts: [...matching] };
}

function safeDecode(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}
