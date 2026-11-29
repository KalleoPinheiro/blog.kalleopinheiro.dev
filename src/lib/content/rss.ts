import { site } from "@/lib/site";

const CHANNEL_TITLE = site.name;
const CHANNEL_DESCRIPTION =
  "Notas sobre engenharia, IA e os atalhos que quase funcionam — React, TypeScript, LLMs e arquitetura de sistemas.";

export interface RssEntry {
  readonly title: string;
  readonly slug: string;
  readonly date: string;
  /** Full article HTML, generated from the MDX source. */
  readonly html: string;
}

/** `2026-05-12` at UTC midnight, as an RSS pubDate. */
export function rssPubDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00.000Z`).toUTCString();
}

/**
 * RSS 2.0 feed. The item description and `content:encoded` both carry the
 * full article HTML so readers that ignore the content module still get the
 * body, not the excerpt.
 */
export function buildRssFeed(
  entries: readonly RssEntry[],
  siteUrl: string,
): string {
  const origin = siteUrl.replace(/\/+$/, "");
  const self = `${origin}/rss.xml`;

  const items = entries
    .map((entry) => {
      const url = `${origin}/posts/${entry.slug}`;
      const html = escapeXml(entry.html);
      return [
        "    <item>",
        `      <title>${escapeXml(entry.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${rssPubDate(entry.date)}</pubDate>`,
        `      <description>${html}</description>`,
        `      <content:encoded>${cdata(entry.html)}</content:encoded>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(CHANNEL_TITLE)}</title>`,
    `    <link>${escapeXml(origin)}</link>`,
    `    <atom:link href="${escapeXml(self)}" rel="self" type="application/rss+xml"/>`,
    `    <description>${escapeXml(CHANNEL_DESCRIPTION)}</description>`,
    "    <language>pt-BR</language>",
    items,
    "  </channel>",
    "</rss>",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function cdata(value: string): string {
  return `<![CDATA[${value.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
}
