import type { PostDocument } from "@/lib/content/load";
import { bodyExcerpt } from "./text";

export interface SearchDocument {
  readonly slug: string;
  readonly title: string;
  readonly href: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly body: string;
}

/** Published posts only. Drafts never enter the client index. */
export function toSearchDocuments(
  posts: readonly PostDocument[],
): SearchDocument[] {
  return posts
    .filter((post) => post.status === "published")
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((post) => ({
      slug: post.slug,
      title: post.title,
      href: `/posts/${post.slug}`,
      summary: post.excerpt,
      tags: [...post.tags],
      body: bodyExcerpt(post.body, 2000),
    }));
}
