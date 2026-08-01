import { PostGrid } from "@still-void/ui/react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostCard } from "@/components/PostCard";
import { getCachedHomePosts } from "@/modules/posts/services/home-posts-cache";
import { filterPostsByTagSlug } from "@/modules/posts/services/tag-index";

// Same deferred-SSG pattern as /posts/[slug]: no params at build time (so the
// build needs no database), every tag rendered and cached on first request,
// with a 1h revalidate safety net on top of the cached posts query.
export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams(): Promise<{ tag: string }[]> {
  return [];
}

interface PageProps {
  params: Promise<{ tag: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { tag } = await params;
  const posts = await getCachedHomePosts();
  const result = filterPostsByTagSlug(posts, tag);
  const label = result.tag ?? tag;
  return {
    title: `#${label} — blog.kalleopinheiro.dev`,
    description: `Posts marcados com a tag ${label}.`,
  };
}

export default async function TagPage({ params }: PageProps) {
  const { tag } = await params;
  const posts = await getCachedHomePosts();
  const result = filterPostsByTagSlug(posts, tag);
  if (!result.tag) notFound();

  return (
    <main className="max-w-[1200px] mx-auto px-6 pt-12 pb-20">
      <Link
        href="/tags"
        className="inline-flex items-center gap-2 text-[12.5px] font-mono mb-10 transition-colors"
        style={{ color: "var(--text-2)" }}
      >
        ← todas as tags
      </Link>
      <div
        className="font-mono text-[11px] uppercase tracking-wider mb-3"
        style={{ color: "var(--text-3)" }}
      >
        /tags/{result.tag.toLowerCase()}
      </div>
      <h1
        className="font-display font-semibold text-[28px] mb-8"
        style={{ color: "var(--text)" }}
      >
        #{result.tag}
        <span
          className="font-mono text-[13px] ml-3 align-middle"
          style={{ color: "var(--text-3)" }}
        >
          {result.posts.length} {result.posts.length === 1 ? "post" : "posts"}
        </span>
      </h1>

      <PostGrid>
        {result.posts.map((post) => (
          <PostCard key={post.slug} post={post} />
        ))}
      </PostGrid>
    </main>
  );
}
