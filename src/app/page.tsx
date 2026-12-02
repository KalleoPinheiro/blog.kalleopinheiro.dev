import { PostGrid } from "@still-void/ui/react";
import { FeaturedCard } from "@/components/FeaturedCard";
import { Hero } from "@/components/Hero";
import { PostCard } from "@/components/PostCard";
import { Sidebar } from "@/components/Sidebar";
import { getVisiblePosts, splitFeatured, toCardPost } from "@/lib/content/load";
import { siteJsonLd } from "@/lib/content/seo";

export const dynamic = "force-static";

export default function Home() {
  const posts = getVisiblePosts().map(toCardPost);
  const { featured, rest } = splitFeatured(posts);

  return (
    <main>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD escapa "<" em siteJsonLd
        dangerouslySetInnerHTML={{ __html: siteJsonLd() }}
      />
      <Hero />
      <div className="max-w-[1200px] mx-auto px-6">
        {featured ? <FeaturedCard post={featured} /> : null}

        <div
          className={
            rest.length > 0
              ? "mt-14 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-12"
              : "mt-14 lg:flex lg:justify-end"
          }
        >
          {rest.length > 0 ? (
            <section className="min-w-0">
              <h2
                className="font-display font-semibold text-[22px] mb-6"
                style={{ color: "var(--text)" }}
              >
                Últimos artigos
              </h2>
              <PostGrid>
                {rest.map((post) => (
                  <PostCard key={post.slug} post={post} />
                ))}
              </PostGrid>
            </section>
          ) : null}
          <div className={rest.length > 0 ? undefined : "w-full lg:w-[320px]"}>
            <Sidebar />
          </div>
        </div>
      </div>
    </main>
  );
}
