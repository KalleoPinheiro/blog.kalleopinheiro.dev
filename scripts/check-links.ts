/**
 * Fetches the sitemap of a running `next start` and checks each path, plus a
 * few content assertions for the migrated post. Internal links only.
 *
 *   CHECK_BASE_URL=http://127.0.0.1:3000 pnpm check:links
 */
import { site } from "../src/lib/site";

const base = (process.env.CHECK_BASE_URL ?? "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);
const origin = site.url;

const POST_PATH = "/posts/rsc-mental-model";
const SENTENCE = "fronteira de serialização";

async function mustGet(path: string, expected = 200): Promise<Response> {
  const url = `${base}${path}`;
  const response = await fetch(url, { redirect: "manual" });
  if (response.status !== expected) {
    throw new Error(`${url} returned ${response.status}, expected ${expected}`);
  }
  return response;
}

async function main(): Promise<void> {
  const home = await mustGet("/");
  const homeHtml = await home.text();
  if (!homeHtml.includes("React Server Components")) {
    throw new Error("home is missing the published post title");
  }

  const robots = await (await mustGet("/robots.txt")).text();
  if (!robots.includes(`Sitemap: ${origin}/sitemap.xml`)) {
    throw new Error("robots.txt is missing the production sitemap URL");
  }
  if (
    !robots.includes("Content-Signal: search=yes, ai-input=yes, ai-train=no") ||
    !robots.includes("Allow: /")
  ) {
    throw new Error("robots.txt is missing Content Signals or Allow");
  }

  const llms = await (await mustGet("/llms.txt")).text();
  if (!llms.startsWith("# blog.kalleopinheiro.com.br")) {
    throw new Error("llms.txt is missing the site H1");
  }
  if (!llms.includes("Base URL: https://blog.kalleopinheiro.com.br/")) {
    throw new Error("llms.txt is missing the base URL");
  }
  if (
    !llms.includes("/posts/rsc-mental-model") ||
    llms.includes("rascunho-oculto")
  ) {
    throw new Error("llms.txt must list the published post and no draft");
  }
  if (!homeHtml.includes('rel="describedby"')) {
    throw new Error("home is missing the describedby link to llms.txt");
  }

  const sitemap = await (await mustGet("/sitemap.xml")).text();
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => match[1] ?? "",
  );
  if (!locs.some((loc) => loc.endsWith(POST_PATH))) {
    throw new Error("sitemap is missing the published post");
  }
  for (const loc of locs) {
    if (!loc.startsWith(origin)) {
      throw new Error(`sitemap loc is not absolute: ${loc}`);
    }
    if (loc.includes("rascunho-oculto")) {
      throw new Error("sitemap includes the draft");
    }
  }

  for (const loc of locs) {
    const path = new URL(loc).pathname;
    await mustGet(path);
  }

  const post = await (await mustGet(POST_PATH)).text();
  if (!post.includes(SENTENCE)) {
    throw new Error("post HTML is missing the migrated body");
  }
  if (!post.includes('id="sec-fronteira"')) {
    throw new Error("post HTML is missing the section anchor");
  }
  if (!post.includes('"@type":"Article"')) {
    throw new Error("post HTML is missing Article JSON-LD");
  }
  if (!post.includes(`${origin}${POST_PATH}`)) {
    throw new Error("post HTML is missing the canonical URL");
  }

  if (
    !post.includes(
      'property="og:image:alt" content="Um modelo mental honesto sobre React Server Components"',
    )
  ) {
    throw new Error("opengraph image alt is not the post title");
  }

  const og = await mustGet(`${POST_PATH}/opengraph-image/post`);
  const ogType = og.headers.get("content-type") ?? "";
  if (!ogType.includes("image/png")) {
    throw new Error(`opengraph image content-type is ${ogType}`);
  }
  const ogBytes = (await og.arrayBuffer()).byteLength;
  if (ogBytes < 1000) {
    throw new Error(`opengraph image is unexpectedly small (${ogBytes} bytes)`);
  }

  const rss = await (await mustGet("/rss.xml")).text();
  if (!rss.includes("<content:encoded>")) {
    throw new Error("RSS feed is missing content:encoded");
  }
  if (!rss.includes(SENTENCE) && !rss.includes("fronteira de serializa")) {
    throw new Error("RSS feed does not include the article body");
  }
  if (!rss.includes(`${origin}${POST_PATH}`)) {
    throw new Error("RSS item link is not absolute");
  }
  if (rss.includes("rascunho-oculto")) {
    throw new Error("RSS includes the draft");
  }

  const sobre = await (await mustGet("/sobre")).text();
  if (!sobre.includes("https://github.com/KalleoPinheiro")) {
    throw new Error("sobre is missing the GitHub profile");
  }
  if (!sobre.includes("https://www.linkedin.com/in/kalleopinheiro/")) {
    throw new Error("sobre is missing the LinkedIn profile");
  }
  if (sobre.includes("https://x.com/") || sobre.includes("twitter.com/")) {
    throw new Error("sobre still links to a placeholder X profile");
  }

  if (homeHtml.includes("ordenar:")) {
    throw new Error("home still shows a sort control that does nothing");
  }
  for (const type of ["WebSite", "Person", "Blog"]) {
    if (!homeHtml.includes(`"@type":"${type}"`)) {
      throw new Error(`home JSON-LD is missing ${type}`);
    }
    if (!sobre.includes(`"@type":"${type}"`)) {
      throw new Error(`sobre JSON-LD is missing ${type}`);
    }
  }

  if (homeHtml.includes("Rascunho que não deve aparecer")) {
    throw new Error("home lists the draft");
  }
  await mustGet("/posts/rascunho-oculto", 404);

  await mustGet("/tags");
  await mustGet("/tags/react");
  await mustGet("/tags/nao-existe", 404);
  await mustGet("/posts/nao-existe", 404);
  for (const route of [
    "/admin",
    "/admin/cms",
    "/admin/curation",
    "/login",
    "/api/routines",
    "/api/routines/ingest",
    "/api/cms",
    "/api/healthcheck",
  ]) {
    await mustGet(route, 404);
  }

  const png = Buffer.from(
    await (await mustGet(`${POST_PATH}/opengraph-image/post`)).arrayBuffer(),
  );
  if (png.subarray(0, 4).toString("hex") !== "89504e47") {
    throw new Error("opengraph image is not a PNG");
  }

  console.log(`links ok: ${locs.length} sitemap url(s) on ${base}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
