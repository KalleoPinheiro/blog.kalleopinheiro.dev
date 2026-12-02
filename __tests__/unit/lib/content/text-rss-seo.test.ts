import { describe, expect, it } from "vitest";
import type { PostDocument } from "@/lib/content/load";
import { remarkCodeMeta } from "@/lib/content/remark-code-meta";
import { buildRssFeed } from "@/lib/content/rss";
import {
  articleJsonLd,
  canonicalUrl,
  siteJsonLd,
  sitemapEntries,
} from "@/lib/content/seo";
import {
  extractToc,
  formatPostDate,
  readingMinutes,
  slugifyHeading,
} from "@/lib/content/text";
import { includeDrafts } from "@/lib/content/visibility";

const SITE = "https://blog.kalleopinheiro.com.br";

function document(overrides: Partial<PostDocument> = {}): PostDocument {
  return {
    title: "Meu post",
    slug: "meu-post",
    date: "2026-05-12",
    status: "published",
    category: "dev",
    tags: ["React"],
    excerpt: "Resumo.",
    lang: "pt-BR",
    body: "corpo",
    toc: [],
    readMin: 1,
    dateLabel: "12 Mai 2026",
    file: "2026-05-12-meu-post.mdx",
    ...overrides,
  };
}

describe("Dado o texto do post", () => {
  it("Deve formatar a data em pt-BR preservando o zero do dia", () => {
    expect(formatPostDate("2026-05-12")).toBe("12 Mai 2026");
    expect(formatPostDate("2026-04-02")).toBe("02 Abr 2026");
  });

  it("Deve extrair H2 explícito e heading markdown na ordem do arquivo", () => {
    // Arrange
    const body = [
      '<H2 id="sec-intro">Por que outro post sobre RSC?</H2>',
      "",
      "```",
      "## isso é código",
      "```",
      "",
      "<CodeBlock>",
      "## também é código",
      "</CodeBlock>",
      "",
      "## Quando NÃO usar RSC",
    ].join("\n");

    // Act
    const toc = extractToc(body);

    // Assert
    expect(toc).toEqual([
      { id: "sec-intro", label: "Por que outro post sobre RSC?" },
      { id: "quando-nao-usar-rsc", label: "Quando NÃO usar RSC" },
    ]);
    expect(slugifyHeading("Quando NÃO usar RSC")).toBe("quando-nao-usar-rsc");
  });

  it("Deve estimar minutos de leitura a partir das palavras", () => {
    expect(readingMinutes("palavra ".repeat(200))).toBe(1);
    expect(readingMinutes("palavra ".repeat(400))).toBe(2);
    expect(readingMinutes("")).toBe(1);
  });
});

describe("Dado o remarkCodeMeta", () => {
  it("Deve copiar title e highlight do fence para o elemento code", () => {
    const tree: {
      type: string;
      children: Array<{
        type: string;
        lang: string;
        meta: string;
        value: string;
        data?: { hProperties?: Record<string, string> };
      }>;
    } = {
      type: "root",
      children: [
        {
          type: "code",
          lang: "tsx",
          meta: 'title="app/page.tsx" highlight=7,8',
          value: "const x = 1",
        },
      ],
    };

    remarkCodeMeta()(tree);

    expect(tree.children[0]?.data?.hProperties).toEqual({
      "data-filename": "app/page.tsx",
      "data-highlight": "7,8",
    });
  });
});

describe("Dado o feed RSS", () => {
  it("Deve incluir o HTML completo do artigo, não só o resumo", () => {
    // Arrange
    const html = "<p>fronteira de serialização</p>";

    // Act
    const xml = buildRssFeed(
      [
        {
          title: "Meu post",
          slug: "meu-post",
          date: "2026-05-12",
          html,
        },
      ],
      `${SITE}/`,
    );

    // Assert
    expect(xml).toContain("<content:encoded>");
    expect(xml).toContain("fronteira de serialização");
    expect(xml).toContain(`<link>${SITE}/posts/meu-post</link>`);
    expect(xml).not.toContain("//posts/");
    expect(xml).toContain("<pubDate>Tue, 12 May 2026 00:00:00 GMT</pubDate>");
  });

  it("Deve escapar XML e fechar CDATA que contenha a sequência de fim", () => {
    // Act
    const xml = buildRssFeed(
      [
        {
          title: "Generics <T> & limites",
          slug: "generics",
          date: "2026-05-12",
          html: "<p>a]]>b</p>",
        },
      ],
      SITE,
    );

    // Assert
    expect(xml).toContain("<title>Generics &lt;T&gt; &amp; limites</title>");
    expect(xml).toContain("]]]]><![CDATA[>");
    expect(xml).not.toContain("<T>");
  });

  it("Deve gerar um canal válido sem posts", () => {
    const xml = buildRssFeed([], SITE);
    expect(xml).toContain("<channel>");
    expect(xml).toContain("<title>blog.kalleopinheiro.com.br</title>");
    expect(xml).not.toContain("<item>");
  });
});

describe("Dado o SEO derivado dos arquivos", () => {
  it("Deve usar o canonical do frontmatter quando existir", () => {
    const post = document({
      canonical: "https://example.com/original",
    });
    expect(canonicalUrl(post)).toBe("https://example.com/original");
    expect(canonicalUrl(document())).toBe(`${SITE}/posts/meu-post`);
  });

  it("Deve emitir Article JSON-LD com a data e sem um < cru", () => {
    // Arrange
    const post = document({ title: "Generics <T>" });

    // Act
    const json = articleJsonLd(post);

    // Assert
    expect(json).toContain('"@type":"Article"');
    expect(json).toContain('"datePublished":"2026-05-12"');
    expect(json).toContain("Generics \\u003cT>");
    expect(json).not.toContain("<T>");
  });

  it("Deve publicar WebSite, Person e Blog sem cidade", () => {
    const json = siteJsonLd();

    expect(json).toContain('"@type":"WebSite"');
    expect(json).toContain('"@type":"Person"');
    expect(json).toContain('"@type":"Blog"');
    expect(json).toContain("https://github.com/KalleoPinheiro");
    expect(json).toContain("https://www.linkedin.com/in/kalleopinheiro/");
    expect(json).not.toContain("Uberlândia");
  });

  it("Deve listar home, post e tag no sitemap", () => {
    // Arrange
    const posts = [
      document(),
      document({ slug: "outro", tags: ["Next.js"], date: "2026-04-02" }),
    ];

    // Act
    const entries = sitemapEntries(posts);

    // Assert
    expect(entries.map((entry) => entry.url)).toEqual(
      expect.arrayContaining([
        SITE,
        `${SITE}/sobre`,
        `${SITE}/tags`,
        `${SITE}/posts/meu-post`,
        `${SITE}/tags/react`,
        `${SITE}/tags/next.js`,
      ]),
    );
  });
});

describe("Dado a visibilidade de rascunhos", () => {
  it("Deve incluir rascunhos fora de produção e no preview da Vercel", () => {
    expect(includeDrafts({ NODE_ENV: "development" })).toBe(true);
    expect(includeDrafts({ NODE_ENV: "test" })).toBe(true);
    expect(includeDrafts({ NODE_ENV: "production" })).toBe(false);
    expect(
      includeDrafts({ NODE_ENV: "production", VERCEL_ENV: "preview" }),
    ).toBe(true);
  });
});
