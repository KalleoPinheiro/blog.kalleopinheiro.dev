import type { Metadata } from "next";
import Link from "next/link";
import { getCachedHomePosts } from "@/modules/posts/services/home-posts-cache";
import { summarizeTags } from "@/modules/posts/services/tag-index";

// Param-less top-level route: like "/", it would prerender at build time and
// therefore needs a live DB in the build environment. `force-dynamic` defers
// it to request time; the underlying query is the cached homepage listing, so
// only a cache miss hits Postgres.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tags — blog.kalleopinheiro.dev",
  description: "Todos os posts do blog organizados por tag.",
};

export default async function TagsPage() {
  const posts = await getCachedHomePosts();
  const tags = summarizeTags(posts);

  return (
    <main className="max-w-[1200px] mx-auto px-6 pt-12 pb-20">
      <div
        className="font-mono text-[11px] uppercase tracking-wider mb-3"
        style={{ color: "var(--text-3)" }}
      >
        /tags
      </div>
      <h1
        className="font-display font-semibold text-[28px] mb-8"
        style={{ color: "var(--text)" }}
      >
        Todas as tags
      </h1>

      {tags.length === 0 ? (
        <p className="text-[14px]" style={{ color: "var(--text-2)" }}>
          Nenhuma tag ainda — os posts publicados aparecem aqui agrupados por
          assunto.
        </p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {tags.map(({ tag, slug, count }) => (
            <Link
              key={slug}
              href={`/tags/${encodeURIComponent(slug)}`}
              className="px-3 py-1.5 rounded-md text-[13px] gradient-border card-hover inline-flex items-center gap-2"
              style={{ background: "var(--surface)", color: "var(--text-2)" }}
            >
              {tag}
              <span
                className="font-mono text-[11px]"
                style={{ color: "var(--text-3)" }}
              >
                {count}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
