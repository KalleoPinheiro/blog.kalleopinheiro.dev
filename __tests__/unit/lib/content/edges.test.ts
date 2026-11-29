import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PostDocument } from "@/lib/content/load";
import {
  getAllPosts,
  getPost,
  loadPostsFrom,
  parsePostFile,
  relatedPosts,
  splitFeatured,
} from "@/lib/content/load";
import { remarkCodeMeta } from "@/lib/content/remark-code-meta";
import {
  ContentValidationError,
  coerceIsoDate,
  formatZodError,
  postFrontmatterSchema,
} from "@/lib/content/schema";
import { articleJsonLd, postMetadata, sitemapEntries } from "@/lib/content/seo";
import {
  socialDirectory,
  validateSocialCompanions,
} from "@/lib/content/social";
import { parseSources } from "@/lib/content/sources";
import { formatPostDate } from "@/lib/content/text";

const FILE = "2026-05-12-um-titulo.mdx";
const FRONT = `title: Um titulo
slug: um-titulo
date: "2026-05-12"
status: published
category: dev
tags:
  - React
excerpt: Um resumo curto.`;

function mdx(frontmatter: string, body = "Texto do post."): string {
  return `---\n${frontmatter}\n---\n\n${body}\n`;
}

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
    file: FILE,
    ...overrides,
  };
}

describe("Dado os cantos do loader", () => {
  it("Deve exigir frontmatter e a data do nome do arquivo", () => {
    expect(() => parsePostFile(FILE, "sem frontmatter\n")).toThrow(
      /missing frontmatter/,
    );
    expect(() =>
      parsePostFile(FILE, mdx(FRONT.replace("2026-05-12", "2026-01-01"))),
    ).toThrow(/does not match the filename date/);
  });

  it("Deve rejeitar corpo vazio e YAML inválido com o nome do arquivo", () => {
    expect(() => parsePostFile(FILE, mdx(FRONT, "   "))).toThrow(
      /body is empty/,
    );
    expect(() => parsePostFile(FILE, "---\n: [\n---\n\ncorpo\n")).toThrow(
      ContentValidationError,
    );
  });

  it("Deve falhar quando o diretório não existe", () => {
    expect(() =>
      loadPostsFrom(path.join(tmpdir(), "posts-ausente-990e")),
    ).toThrow(/Cannot read posts directory/);
  });

  it("Deve rejeitar dois arquivos com o mesmo slug", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "dup-"));
    const first = `title: Um
slug: mesmo
date: "2026-01-01"
status: published
category: dev
tags:
  - React
excerpt: Um.`;
    const second = first
      .replace("2026-01-01", "2026-02-01")
      .replace("title: Um", "title: Dois");
    writeFileSync(path.join(dir, "2026-01-01-mesmo.mdx"), mdx(first));
    writeFileSync(
      path.join(dir, "2026-02-01-mesmo.mdx"),
      mdx(second.replace('date: "2026-01-01"', 'date: "2026-02-01"')),
    );

    expect(() => loadPostsFrom(dir)).toThrow(/duplicate slug "mesmo"/);
    rmSync(dir, { recursive: true, force: true });
  });

  it("Deve reler o disco em development e cachear fora dele", () => {
    vi.stubEnv("NODE_ENV", "development");
    try {
      expect(
        getAllPosts().some((post) => post.slug === "rsc-mental-model"),
      ).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }

    const cached = getAllPosts();
    expect(getAllPosts()).toBe(cached);
  });

  it("Deve não relacionar um slug desconhecido e aceitar lista vazia no destaque", () => {
    expect(relatedPosts([document()], "ausente")).toEqual([]);
    expect(splitFeatured([])).toEqual({ featured: undefined, rest: [] });
    expect(getPost("slug-que-nao-existe")).toBeUndefined();
  });
});

describe("Dado o schema e o SEO nos casos de borda", () => {
  it("Deve recusar URL que não é http(s)", () => {
    const base = {
      title: "Um titulo",
      slug: "um-titulo",
      date: "2026-05-12",
      status: "published" as const,
      category: "dev" as const,
      tags: ["React"],
      excerpt: "Um resumo curto.",
    };
    expect(
      postFrontmatterSchema.safeParse({ ...base, canonical: "notaurl" })
        .success,
    ).toBe(false);
    expect(
      postFrontmatterSchema.safeParse({
        ...base,
        canonical: "ftp://example.com/a",
      }).success,
    ).toBe(false);
  });

  it("Deve devolver o valor cru quando a data não é um Date", () => {
    expect(coerceIsoDate("2026-05-12")).toBe("2026-05-12");
    expect(coerceIsoDate(new Date("invalid"))).toBeInstanceOf(Date);
  });

  it("Deve nomear a raiz quando o erro do Zod não tem caminho", () => {
    expect(
      formatZodError("arquivo.mdx", {
        issues: [{ path: [], message: "ruim" }],
      }),
    ).toBe("arquivo.mdx: (root): ruim");
  });

  it("Deve recusar uma data impossível de formatar", () => {
    expect(() => formatPostDate("2026")).toThrow(/Cannot format date/);
  });

  it("Deve incluir a série no JSON-LD e a data de atualização nos metadados", () => {
    const post = document({
      series: "Fronteiras",
      updated: "2026-06-01",
    });
    expect(articleJsonLd(post)).toContain("CreativeWorkSeries");
    expect(articleJsonLd(post)).toContain("Fronteiras");
    const metadata = postMetadata(post);
    expect(
      metadata.openGraph && "modifiedTime" in metadata.openGraph
        ? metadata.openGraph.modifiedTime
        : undefined,
    ).toBe("2026-06-01");
  });

  it("Deve publicar a home no sitemap mesmo sem posts", () => {
    expect(sitemapEntries([])[0]?.url).toBe(
      "https://blog.kalleopinheiro.com.br",
    );
  });

  it("Deve rejeitar YAML quebrado na lista de fontes", () => {
    expect(() => parseSources(":\n  - [")).toThrow(ContentValidationError);
  });
});

describe("Dado os companheiros sociais", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    dirs.length = 0;
  });

  it("Deve apontar o diretório padrão e um arquivo solto", () => {
    expect(socialDirectory()).toContain(`${path.sep}content${path.sep}social`);
    const dir = mkdtempSync(path.join(tmpdir(), "social-"));
    dirs.push(dir);
    writeFileSync(path.join(dir, "notas.txt"), "oi");
    expect(validateSocialCompanions(dir, new Set()).join("\n")).toContain(
      "expected a directory",
    );
  });

  it("Deve reportar quando o caminho não é um diretório", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "social-file-"));
    dirs.push(dir);
    const file = path.join(dir, "nao-e-pasta");
    writeFileSync(file, "oi");
    expect(validateSocialCompanions(file, new Set())[0]).toContain(
      "Cannot read",
    );
  });

  it("Deve ignorar arquivo oculto dentro do slug", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "social-dot-"));
    dirs.push(dir);
    mkdirSync(path.join(dir, "rsc-mental-model"));
    writeFileSync(path.join(dir, "rsc-mental-model", ".keep"), "");
    writeFileSync(path.join(dir, "rsc-mental-model", "linkedin.md"), "oi");
    expect(
      validateSocialCompanions(dir, new Set(["rsc-mental-model"])),
    ).toEqual([]);
  });
});

describe("Dado o remark das cercas de código", () => {
  it("Deve deixar o título vazio quando a cerca não declara title", () => {
    const tree = {
      type: "root",
      children: [{ type: "code", meta: "highlight=2", lang: "ts" }],
    };
    remarkCodeMeta()(tree);
    expect(tree.children[0]).toMatchObject({
      data: { hProperties: { "data-filename": "", "data-highlight": "2" } },
    });
  });
});
