import type { Metadata } from "next";
import { site } from "@/lib/site";
import { summarizeTags } from "@/lib/tags";
import type { PostDocument } from "./load";

/** Id passed to `generateImageMetadata`. It is the last segment of the image URL. */
export const POST_OG_ID = "post";

export function postOpenGraphPath(slug: string): string {
  return `/posts/${slug}/opengraph-image/${POST_OG_ID}`;
}

export function canonicalUrl(
  post: Pick<PostDocument, "slug" | "canonical">,
): string {
  return post.canonical ?? `${site.url}/posts/${post.slug}`;
}

export function postMetadata(post: PostDocument): Metadata {
  const url = canonicalUrl(post);
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      title: post.title,
      description: post.excerpt,
      publishedTime: post.date,
      modifiedTime: post.updated ?? post.date,
      authors: [site.author],
      tags: [...post.tags],
      locale: "pt_BR",
      siteName: site.name,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
    },
  };
}

/** WebSite, Person and Blog. No address: the bio already carries a city and stays out of here. */
export function siteJsonLd(): string {
  const personId = `${site.url}/#person`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${site.url}/#website`,
        name: site.name,
        url: site.url,
        description: site.description,
        inLanguage: site.locale,
        author: { "@id": personId },
      },
      {
        "@type": "Person",
        "@id": personId,
        name: site.author,
        url: `${site.url}/sobre`,
        sameAs: [site.social.github, site.social.linkedin],
      },
      {
        "@type": "Blog",
        "@id": `${site.url}/#blog`,
        name: site.name,
        url: site.url,
        description: site.description,
        inLanguage: site.locale,
        author: { "@id": personId },
      },
    ],
  };
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

/** Article JSON-LD, safe to drop into a script tag (`<` is escaped). */
export function articleJsonLd(post: PostDocument): string {
  const data = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    inLanguage: post.lang,
    keywords: post.tags.join(", "),
    author: {
      "@type": "Person",
      name: site.author,
      url: `${site.url}/sobre`,
    },
    publisher: {
      "@type": "Person",
      name: site.author,
      url: site.url,
    },
    mainEntityOfPage: canonicalUrl(post),
    image: `${site.url}${postOpenGraphPath(post.slug)}`,
    ...(post.series
      ? {
          isPartOf: {
            "@type": "CreativeWorkSeries",
            name: post.series,
          },
        }
      : {}),
  };
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

export interface SitemapEntry {
  readonly url: string;
  readonly lastModified: string;
}

export function sitemapEntries(posts: readonly PostDocument[]): SitemapEntry[] {
  const latest = posts[0]?.updated ?? posts[0]?.date ?? "2026-05-12";
  const entries: SitemapEntry[] = [
    { url: site.url, lastModified: latest },
    { url: `${site.url}/sobre`, lastModified: latest },
    { url: `${site.url}/tags`, lastModified: latest },
  ];

  for (const post of posts) {
    entries.push({
      url: `${site.url}/posts/${post.slug}`,
      lastModified: post.updated ?? post.date,
    });
  }

  for (const tag of summarizeTags(posts)) {
    entries.push({
      url: `${site.url}/tags/${encodeURIComponent(tag.slug)}`,
      lastModified: latest,
    });
  }

  return entries;
}
