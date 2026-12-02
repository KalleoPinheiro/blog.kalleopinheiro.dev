import { expect, test } from "@playwright/test";

const SITE = "https://blog.kalleopinheiro.com.br";
const POST = "/posts/rsc-mental-model";
const DRAFT = "/posts/rascunho-oculto";

const REMOVED = [
  "/admin",
  "/admin/cms",
  "/admin/curation",
  "/login",
  "/api/routines",
  "/api/routines/ingest",
  "/api/cms",
  "/api/healthcheck",
];

test.describe("Dado o build de produção", () => {
  test("Deve listar só o post publicado, com o rascunho mais novo de fora", async ({
    page,
  }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("link", { name: /React Server Components/ }),
    ).toBeVisible();
    await expect(page.getByText("Rascunho que não deve aparecer")).toHaveCount(
      0,
    );
    await expect(page.locator(".sv-featured-card")).toHaveCount(1);
  });

  test("Deve renderizar o post de RSC com componentes e blocos de código", async ({
    page,
  }) => {
    await page.goto(POST);
    await expect(page.locator(".sv-prose")).toBeVisible();
    await expect(page.locator("#sec-fronteira")).toBeVisible();
    await expect(
      page.getByText("fronteira de serialização").first(),
    ).toBeVisible();
    await expect(
      page.getByText("app/posts/[slug]/page.tsx", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("lib/posts.ts").first()).toBeVisible();
    await expect(page.getByText("use cache")).toBeVisible();
    await expect(page.getByText("Full Route Cache")).toBeVisible();
  });

  test("Deve responder 404 para slug desconhecido e para o rascunho", async ({
    request,
  }) => {
    expect((await request.get("/posts/nao-existe")).status()).toBe(404);
    expect((await request.get(DRAFT)).status()).toBe(404);
  });

  test("Deve listar tags publicadas e 404 para uma tag inexistente", async ({
    page,
    request,
  }) => {
    await page.goto("/tags");
    await expect(page.getByRole("link", { name: /React/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Next\.js/ })).toBeVisible();
    await page.goto("/tags/react");
    await expect(
      page.getByRole("link", { name: /React Server Components/ }),
    ).toBeVisible();
    await expect(page.getByText("Rascunho que não deve aparecer")).toHaveCount(
      0,
    );
    expect((await request.get("/tags/nao-existe")).status()).toBe(404);
  });

  test("Deve linkar GitHub e LinkedIn no sobre, sem X", async ({ page }) => {
    await page.goto("/sobre");
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "GITHUB" })).toHaveAttribute(
      "href",
      "https://github.com/KalleoPinheiro",
    );
    await expect(main.getByRole("link", { name: "LINKEDIN" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/kalleopinheiro/",
    );
    await expect(
      main.getByRole("link", { name: /twitter|x \/ twitter/i }),
    ).toHaveCount(0);
  });

  test("Deve publicar sitemap, robots e RSS com URL absoluta e corpo completo", async ({
    request,
  }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain('<?xml version="1.0"');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1] ?? "",
    );
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) {
      expect(loc.startsWith(`${SITE}/`) || loc === SITE).toBe(true);
      expect(loc).not.toContain("rascunho-oculto");
    }
    expect(locs).toContain(`${SITE}/posts/rsc-mental-model`);

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(robots).toContain(
      "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    );
    expect(robots).toContain("Allow: /");

    const rss = await (await request.get("/rss.xml")).text();
    expect(rss).toContain('<?xml version="1.0"');
    expect(rss).toContain("<rss");
    expect(rss).toContain("<content:encoded>");
    expect(rss).toContain("fronteira de serialização");
    expect(rss).toContain(`${SITE}/posts/rsc-mental-model`);
    expect(rss).not.toContain("Rascunho que não deve aparecer");
    expect(rss).not.toContain("rascunho-oculto");
  });

  test("Deve expor metadata, JSON-LD e uma imagem OG em PNG", async ({
    request,
  }) => {
    const html = await (await request.get(POST)).text();
    expect(html).toContain("<title>");
    expect(html).toContain("React Server Components");
    expect(html).toContain('name="description"');
    expect(html).toContain(
      `rel="canonical" href="${SITE}/posts/rsc-mental-model"`,
    );
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:description"');
    expect(html).toContain('name="twitter:card"');
    expect(html).toContain("summary_large_image");

    const jsonLd = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    )?.[1];
    expect(jsonLd).toBeTruthy();
    const article = JSON.parse(jsonLd ?? "{}") as {
      "@type"?: string;
      headline?: string;
      datePublished?: string;
      mainEntityOfPage?: string;
      author?: { name?: string };
    };
    expect(article["@type"]).toBe("Article");
    expect(article.headline).toContain("React Server Components");
    expect(article.datePublished).toBe("2026-05-12");
    expect(article.mainEntityOfPage).toBe(`${SITE}/posts/rsc-mental-model`);
    expect(article.author?.name).toBe("Kalleo Pinheiro");

    const image = await request.get(`${POST}/opengraph-image/post`);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toContain("image/png");
    const bytes = await image.body();
    expect(bytes.subarray(0, 4).toString("hex")).toBe("89504e47");
  });

  test("Deve responder 404 nas rotas removidas", async ({ request }) => {
    for (const route of REMOVED) {
      expect((await request.get(route)).status(), route).toBe(404);
    }
  });

  test("Deve não ter link interno quebrado nas páginas públicas", async ({
    request,
    page,
  }) => {
    const paths = ["/", POST, "/tags", "/tags/react", "/sobre"];
    const hrefs = new Set<string>();
    for (const path of paths) {
      await page.goto(path);
      const found = await page
        .locator("a[href]")
        .evaluateAll((anchors) =>
          anchors.map((anchor) => anchor.getAttribute("href") ?? ""),
        );
      for (const href of found) {
        if (href.startsWith("/") && !href.startsWith("//")) {
          hrefs.add(href.split("#")[0] || "/");
        }
      }
    }
    expect(hrefs.size).toBeGreaterThan(3);
    for (const href of hrefs) {
      expect((await request.get(href)).status(), href).toBeLessThan(400);
    }
  });
});
