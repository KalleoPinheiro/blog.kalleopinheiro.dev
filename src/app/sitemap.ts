import type { MetadataRoute } from "next";
import { getVisiblePosts } from "@/lib/content/load";
import { sitemapEntries } from "@/lib/content/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(getVisiblePosts());
}
