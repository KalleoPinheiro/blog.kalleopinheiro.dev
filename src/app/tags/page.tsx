import type { Metadata } from "next";
import Link from "next/link";
import { getVisiblePosts } from "@/lib/content/load";
import { summarizeTags } from "@/lib/tags";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Tags",
  description: "Todos os posts do blog organizados por tag.",
  alternates: { canonical: "/tags" },
};

export default function TagsPage() {
  const tags = summarizeTags(getVisiblePosts());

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
