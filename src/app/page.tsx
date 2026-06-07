import { FeaturedCard } from "@/components/FeaturedCard";
import { Hero } from "@/components/Hero";
import { PostCard } from "@/components/PostCard";
import { Sidebar } from "@/components/Sidebar";
import { listPosts } from "@/modules/posts/api/post.controller";
import { getPostRepository } from "@/modules/posts/data/post.repository";

// Posts are database-backed and mutable via the admin CRUD, so the homepage
// renders per request instead of being prerendered at build time — keeping the
// build free of any database dependency (DATABASE_URL is a runtime concern).
export const dynamic = "force-dynamic";

export default async function Home() {
  const posts = await listPosts(getPostRepository(), {});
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
            <div className="grid gap-5 md:grid-cols-2">
              {rest.map((p) => (
                <PostCard key={p.slug} post={p} />
              ))}
            </div>
          </section>
          <Sidebar />
        </div>
      </main>
    </div>
  );
}
