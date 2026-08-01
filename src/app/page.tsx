import { PostGrid } from "@still-void/ui/react";
import { FeaturedCard } from "@/components/FeaturedCard";
import { Hero } from "@/components/Hero";
import { PostCard } from "@/components/PostCard";
import { Sidebar } from "@/components/Sidebar";
import { getCachedHomePosts } from "@/modules/posts/services/home-posts-cache";

// "/" is a param-less top-level route: it always prerenders eagerly at build
// (verified empirically — Next 16 has no deferred-first-request mechanism for
// it, unlike a dynamic segment with an empty `generateStaticParams`), so it
// cannot be made static without a live DB at build time. `force-dynamic`
// stays; the query itself is cached (see home-posts-cache.ts, P1, Fase 10) so
// only a cache miss or an explicit `revalidateTag`/`revalidatePath("/")` hits
// Postgres — not every request.
export const dynamic = "force-dynamic";

export default async function Home() {
  const posts = await getCachedHomePosts();
  const featured = posts.find((p) => p.featured);
  const rest = posts.filter((p) => !p.featured);

  return (
    <div>
      <Hero />
      <main className="max-w-[1200px] mx-auto px-6">
        {featured ? <FeaturedCard post={featured} /> : null}

        <div className="mt-14 grid grid-cols-1 md:grid-cols-[1fr_320px] gap-12">
          <section>
            <div className="flex items-end justify-between mb-6">
              <h2
                className="font-display font-semibold text-[22px]"
                style={{ color: "var(--text)" }}
              >
                Últimos artigos
              </h2>
              <div
                className="flex items-center gap-2 font-mono text-[11px]"
                style={{ color: "var(--text-3)" }}
              >
                <span>ordenar:</span>
                <span style={{ color: "var(--text-2)" }}>recentes</span>
              </div>
            </div>
            <PostGrid>
              {rest.map((p) => (
                <PostCard key={p.slug} post={p} />
              ))}
            </PostGrid>
          </section>
          <Sidebar />
        </div>
      </main>
    </div>
  );
}
