import { Prose } from "@still-void/ui/react";
import { ReadingProgress } from "@still-void/ui/react/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleTOC } from "@/components/ArticleTOC";
import { CategoryPill } from "@/components/CategoryPill";
import { RscMentalModelBody } from "@/content/posts/rsc-mental-model";
import { RSC_TOC, type TocItem } from "@/lib/posts";
import {
  getPostBySlug,
  getRelatedPosts,
} from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";

const BODIES: Record<string, { Body: () => React.ReactNode; toc: TocItem[] }> =
  {
    "rsc-mental-model": { Body: RscMentalModelBody, toc: RSC_TOC },
  };

// Posts live in the database and are mutable via the admin CRUD; the primary
// cache invalidation is `revalidatePath` (post.actions.ts / curation.actions.ts
// on publish), `revalidate` is a 1h safety net (P1, Fase 10). No
// `generateStaticParams` results means the build still needs no database
// connection — every slug is rendered (and cached) on its first real request.
export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return [];
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PostPage({ params }: PageProps) {
  const { slug } = await params;
  const repository = getPostRepository();
  const post = await getPostBySlug(repository, slug);
  if (!post) notFound();

  const related = await getRelatedPosts(repository, slug, 2);
  const body = BODIES[slug];

  return (
    <div>
      <ReadingProgress />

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
              {post.date} · {post.readMin} min de leitura
            </span>
          </div>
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
                {post.author}
              </div>
              <div
                className="text-[12px] font-mono"
                style={{ color: "var(--text-3)" }}
              >
                @kalleopinheiro
              </div>
            </div>
          </div>

          <div className="divider-fade my-10" />

          <Prose>
            {body ? (
              <body.Body />
            ) : (
              <p style={{ color: "var(--text-2)" }}>
                Este artigo ainda está em rascunho. Em breve.
              </p>
            )}
          </Prose>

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
                Escrito por <strong>{post.author}</strong>
              </div>
              <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                Eng. de software em São Paulo. Tópicos favoritos: sistemas, IA e
                linguagens.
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
                {related.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/posts/${p.slug}`}
                    className="block p-4 rounded-lg gradient-border card-hover"
                    style={{ background: "var(--surface)" }}
                  >
                    <CategoryPill category={p.category} />
                    <div
                      className="font-display font-medium mt-2 text-[15.5px] leading-snug"
                      style={{ color: "var(--text)" }}
                    >
                      {p.title}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </article>

        <div className="hidden lg:block">
          {body ? <ArticleTOC items={body.toc} /> : null}
        </div>
      </div>
    </div>
  );
}
