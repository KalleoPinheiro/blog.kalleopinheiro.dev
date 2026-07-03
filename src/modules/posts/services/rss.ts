import type { Post } from "../domain/post.types";

const CHANNEL_TITLE = "blog.kalleopinheiro.dev";
const CHANNEL_DESCRIPTION =
  "Notas sobre engenharia, IA e os atalhos que quase funcionam — React, TypeScript, LLMs e arquitetura de sistemas.";

/**
 * Builds an RSS 2.0 feed for the given posts. `siteUrl` is the public origin
 * used to absolutize item links (a trailing slash is tolerated).
 */
export function buildRssFeed(posts: Post[], siteUrl: string): string {
  const origin = siteUrl.replace(/\/+$/, "");

  const items = posts
    .map((post) => {
      const url = `${origin}/posts/${post.slug}`;
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        `      <pubDate>${new Date(post.createdAt).toUTCString()}</pubDate>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    `    <title>${escapeXml(CHANNEL_TITLE)}</title>`,
    `    <link>${escapeXml(origin)}</link>`,
    `    <description>${escapeXml(CHANNEL_DESCRIPTION)}</description>`,
    "    <language>pt-BR</language>",
    items,
    "  </channel>",
    "</rss>",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
