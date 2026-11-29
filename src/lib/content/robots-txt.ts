/**
 * robots.txt with Content Signals (contentsignals.org).
 * search and ai-input are allowed; training is not. Drafts are never listed.
 */
export function buildRobotsTxt(siteUrl: string): string {
  const origin = siteUrl.replace(/\/+$/, "");
  return [
    "User-Agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    "Allow: /",
    "",
    `Host: ${origin}`,
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}
