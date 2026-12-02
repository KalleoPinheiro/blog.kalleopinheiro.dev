import { Prose } from "@still-void/ui/react";
import { ReadingProgress } from "@still-void/ui/react/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleTOC } from "@/components/ArticleTOC";
import { CategoryPill } from "@/components/CategoryPill";
import { getPost, getVisiblePosts, relatedPosts } from "@/lib/content/load";
import { renderPostBody } from "@/lib/content/render-body";
import { articleJsonLd, postMetadata } from "@/lib/content/seo";
import { formatPostDate } from "@/lib/content/text";
import { site } from "@/lib/site";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  return getVisiblePosts().map((post) => ({ slug: post.slug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  return postMetadata(post);
}

export default async function PostPage({ params }: PageProps) {
  const { slug } = await params;
  const posts = getVisiblePosts();
  const post = posts.find((item) => item.slug === slug);
  if (!post) notFound();

  const body = await renderPostBody(post.body);
  const related = relatedPosts(posts, slug, 2);

  return (
    <main>
      <ReadingProgress />
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD escapa "<" em articleJsonLd
        dangerouslySetInnerHTML={{ __html: articleJsonLd(post) }}
      />

      <div className="max-w-[1200px] mx-auto px-6 pt-12 pb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[12.5px] font-mono mb-10 transition-colors"
          style={{ color: "var(--text-2)" }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          voltar para posts
        </Link>
      </div>

      <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-16">
        <article className="max-w-[680px] mx-auto w-full">
          <div className="flex items-center gap-3 mb-5">
            <CategoryPill category={post.category} />
            <span
              className="font-mono text-[11px]"
              style={{ color: "var(--text-3)" }}
            >
              {post.dateLabel} · {post.readMin} min de leitura
              {post.updatedLabel ? ` · atualizado em ${post.updatedLabel}` : ""}
            </span>
          </div>
          {post.series ? (
            <div
              className="font-mono text-[11px] uppercase tracking-wider mb-3"
              style={{ color: "var(--text-3)" }}
            >
              {post.series}
            </div>
          ) : null}
          <h1
            className="font-display font-semibold text-[42px] md:text-[48px] leading-[1.08] tracking-tight"
            style={{ color: "var(--text)", textWrap: "balance" }}
          >
            {post.title}
          </h1>

          <div className="flex items-center gap-3 mt-8">
            <div
              className="w-9 h-9 rounded-full gradient-border flex items-center justify-center"
              style={{ background: "var(--surface)" }}
            >
              <span
                className="font-display font-semibold text-[13px]"
                style={{ color: "var(--text)" }}
              >
                KP
              </span>
            </div>
            <div className="leading-tight">
              <div className="text-[13.5px]" style={{ color: "var(--text)" }}>
                {site.author}
              </div>
              <div
                className="text-[12px] font-mono"
                style={{ color: "var(--text-3)" }}
              >
                {site.authorHandle}
              </div>
            </div>
          </div>

          {post.cover ? (
            // biome-ignore lint/performance/noImgElement: a capa é opcional e pode ser uma URL externa
            <img
              src={post.cover}
              alt={post.title}
              className="mt-10 w-full rounded-lg"
            />
          ) : null}

          <div className="divider-fade my-10" />

          <Prose>{body}</Prose>

          {post.sources && post.sources.length > 0 ? (
            <section className="mt-12">
              <h2
                className="font-mono text-[11px] uppercase tracking-wider mb-4"
                style={{ color: "var(--text-3)" }}
              >
                Fontes
              </h2>
              <ul className="space-y-3">
                {post.sources.map((source) => (
                  <li key={source.url} className="text-[14px]">
                    <a
                      href={source.url}
                      style={{ color: "var(--text)" }}
                      rel="noreferrer"
                    >
                      {source.title}
                    </a>
                    <div
                      className="font-mono text-[11px] mt-1"
                      style={{ color: "var(--text-3)" }}
                    >
                      {source.publisher} · {formatPostDate(source.date)}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <div className="divider-fade my-14" />

          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-full gradient-border flex items-center justify-center"
              style={{ background: "var(--surface)" }}
            >
              <span
                className="font-display font-semibold text-[15px]"
                style={{ color: "var(--text)" }}
              >
                KP
              </span>
            </div>
            <div>
              <div className="text-[14px]" style={{ color: "var(--text)" }}>
                Escrito por <strong>{site.author}</strong>
              </div>
              <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                {site.authorBio}
              </div>
            </div>
          </div>

          {related.length > 0 ? (
            <div className="mt-14">
              <div
                className="font-mono text-[11px] uppercase tracking-wider mb-4"
                style={{ color: "var(--text-3)" }}
              >
                Leia também
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                {related.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/posts/${item.slug}`}
                    className="block p-4 rounded-lg gradient-border card-hover"
                    style={{ background: "var(--surface)" }}
                  >
                    <CategoryPill category={item.category} />
                    <div
                      className="font-display font-medium mt-2 text-[15.5px] leading-snug"
                      style={{ color: "var(--text)" }}
                    >
                      {item.title}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </article>

        <div className="hidden lg:block">
          {post.toc.length > 0 ? <ArticleTOC items={post.toc} /> : null}
        </div>
      </div>
    </main>
  );
}
