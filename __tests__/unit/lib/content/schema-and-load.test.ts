import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { PostDocument } from "@/lib/content/load";
import {
  loadPostsFrom,
  parsePostFile,
  postsDirectory,
  relatedPosts,
  selectVisiblePosts,
  splitFeatured,
  toCardPost,
} from "@/lib/content/load";
import {
  ContentValidationError,
  postFrontmatterSchema,
} from "@/lib/content/schema";

const FILE = "2026-05-12-um-titulo.mdx";

function mdx(
  frontmatter: string,
  body = "Um parágrafo com texto de verdade.",
): string {
  return `---\n${frontmatter}\n---\n\n${body}\n`;
}

const VALID_FRONTMATTER = `title: Um titulo
slug: um-titulo
date: "2026-05-12"
status: published
category: dev
tags:
  - React
excerpt: Um resumo curto.`;

function document(overrides: Partial<PostDocument> = {}): PostDocument {
  return {
    title: "Um titulo",
    slug: "um-titulo",
    date: "2026-05-12",
    status: "published",
    category: "dev",
    tags: ["React"],
    excerpt: "Um resumo curto.",
    lang: "pt-BR",
    body: "corpo",
    toc: [],
    readMin: 1,
    dateLabel: "12 Mai 2026",
    file: FILE,
    ...overrides,
  };
}

describe("Dado o schema de frontmatter", () => {
  it("Deve assumir lang pt-BR quando o campo falta", () => {
    // Arrange
    const parsed = parsePostFile(FILE, mdx(VALID_FRONTMATTER));

    // Assert
    expect(parsed.lang).toBe("pt-BR");
    expect(parsed.dateLabel).toBe("12 Mai 2026");
  });

  it("Deve aceitar as categorias carreira e fde", () => {
    // Arrange / Act
    const carreira = postFrontmatterSchema.parse({
      title: "Carreira",
      slug: "carreira",
      date: "2026-01-02",
      status: "draft",
      category: "carreira",
      tags: ["Gestão"],
      excerpt: "Notas.",
    });

    // Assert
    expect(carreira.category).toBe("carreira");
  });

  it("Deve coerir uma data YAML não quotada (Date) para YYYY-MM-DD", () => {
    // Arrange
    const date = new Date("2026-05-12T00:00:00.000Z");

    // Act
    const parsed = postFrontmatterSchema.parse({
      title: "Um titulo",
      slug: "um-titulo",
      date,
      status: "published",
      category: "dev",
      tags: ["React"],
      excerpt: "Um resumo curto.",
    });

    // Assert
    expect(parsed.date).toBe("2026-05-12");
  });

  it("Deve rejeitar categoria, data impossível e updated anterior", () => {
    // Arrange / Act
    const badCategory = postFrontmatterSchema.safeParse({
      title: "Um titulo",
      slug: "um-titulo",
      date: "2026-05-12",
      status: "published",
      category: "blog",
      tags: ["React"],
      excerpt: "Um resumo curto.",
    });
    const badDate = postFrontmatterSchema.safeParse({
      title: "Um titulo",
      slug: "um-titulo",
      date: "2026-02-31",
      status: "published",
      category: "dev",
      tags: ["React"],
      excerpt: "Um resumo curto.",
    });
    const badUpdated = postFrontmatterSchema.safeParse({
      title: "Um titulo",
      slug: "um-titulo",
      date: "2026-05-12",
      updated: "2026-05-01",
      status: "published",
      category: "dev",
      tags: ["React"],
      excerpt: "Um resumo curto.",
    });

    // Assert
    expect(badCategory.success).toBe(false);
    expect(badDate.success).toBe(false);
    expect(badUpdated.success).toBe(false);
  });
});

describe("Dado o loader de posts", () => {
  it("Deve falhar quando o slug ou a data divergem do nome do arquivo", () => {
    // Arrange / Act / Assert
    expect(() =>
      parsePostFile(
        FILE,
        mdx(VALID_FRONTMATTER.replace("slug: um-titulo", "slug: outro")),
      ),
    ).toThrow(/filename slug/);
    expect(() => parsePostFile("nota.mdx", mdx(VALID_FRONTMATTER))).toThrow(
      ContentValidationError,
    );
  });

  it("Deve agregar erros de mais de um arquivo", () => {
    // Arrange
    const dir = mkdtempSync(path.join(tmpdir(), "posts-"));
    writeFileSync(path.join(dir, "not-mdx.txt"), "oi");
    writeFileSync(
      path.join(dir, FILE),
      mdx(VALID_FRONTMATTER.replace("category: dev", "category: nope")),
    );

    // Act
    let caught: unknown;
    try {
      loadPostsFrom(dir);
    } catch (error) {
      caught = error;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    // Assert — both files are reported, not just the first.
    expect(caught).toBeInstanceOf(ContentValidationError);
    const message = (caught as Error).message;
    expect(message).toContain("not-mdx.txt");
    expect(message).toContain("category");
  });

  it("Deve ocultar rascunhos em produção e mostrá-los no preview", () => {
    // Arrange
    const posts = [
      document({ slug: "publicado", date: "2026-05-12", status: "published" }),
      document({
        slug: "rascunho",
        date: "2026-06-01",
        status: "draft",
        file: "2026-06-01-rascunho.mdx",
      }),
    ];

    // Act
    const production = selectVisiblePosts(posts, { NODE_ENV: "production" });
    const preview = selectVisiblePosts(posts, {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
    });

    // Assert
    expect(production.map((post) => post.slug)).toEqual(["publicado"]);
    expect(preview.map((post) => post.slug)).toEqual(["rascunho", "publicado"]);
  });

  it("Deve destacar o post mais recente e relacionar pela categoria", () => {
    // Arrange
    const posts = [
      document({
        slug: "novo",
        date: "2026-05-12",
        category: "dev",
        tags: ["React"],
      }),
      document({
        slug: "velho",
        date: "2026-04-02",
        category: "dev",
        tags: ["React"],
      }),
      document({
        slug: "ia",
        date: "2026-04-01",
        category: "ia",
        tags: ["LLM"],
      }),
    ];

    // Act
    const visible = selectVisiblePosts(posts, { NODE_ENV: "production" });
    const { featured, rest } = splitFeatured(visible);

    // Assert
    expect(featured?.slug).toBe("novo");
    expect(rest.map((post) => post.slug)).toEqual(["velho", "ia"]);
    expect(relatedPosts(visible, "novo").map((post) => post.slug)).toEqual([
      "velho",
    ]);
    expect(toCardPost(visible[0]).date).toBe("12 Mai 2026");
    expect(toCardPost(visible[0]).author).toBe("Kalleo Pinheiro");
  });

  it("Deve pontuar tags em comum e desempatar pelo post mais recente", () => {
    // Arrange
    const posts = [
      document({
        slug: "atual",
        date: "2026-05-01",
        category: "dev",
        tags: ["React", "Next.js"],
      }),
      document({
        slug: "mesma-categoria",
        date: "2026-04-01",
        category: "dev",
        tags: ["CSS"],
      }),
      document({
        slug: "tags-novas",
        date: "2026-06-01",
        category: "ia",
        tags: ["React", "Next.js"],
      }),
      document({
        slug: "tags-velhas",
        date: "2026-01-01",
        category: "ia",
        tags: ["React", "Next.js"],
      }),
      document({
        slug: "nada",
        date: "2026-07-01",
        category: "ts",
        tags: ["CSS"],
      }),
    ];

    // Act
    const related = relatedPosts(posts, "atual", 3).map((post) => post.slug);

    // Assert — duas tags (2) vencem a categoria sozinha (1); a data desempata.
    expect(related).toEqual(["tags-novas", "tags-velhas", "mesma-categoria"]);
  });

  it("Deve publicar o post migrado de RSC com o sumário original", () => {
    // Arrange / Act
    const posts = loadPostsFrom(postsDirectory());
    const post = posts.find((item) => item.slug === "rsc-mental-model");

    // Assert
    expect(post?.status).toBe("published");
    expect(post?.title).toContain("React Server Components");
    expect(post?.category).toBe("dev");
    expect(post?.date).toBe("2026-05-12");
    expect(post?.tags).toEqual(["React", "Next.js", "Performance"]);
    expect(post?.toc.map((item) => item.id)).toEqual([
      "sec-intro",
      "sec-fronteira",
      "sec-dados",
      "sec-cache",
      "sec-quando",
      "sec-fim",
    ]);
    expect(post?.body).toContain("fronteira de serialização");
    expect(posts.some((item) => item.slug === "prompt-as-code")).toBe(false);

    const draft = posts.find((item) => item.slug === "rascunho-oculto");
    expect(draft?.status).toBe("draft");
    expect(draft && draft.date > (post?.date ?? "")).toBe(true);

    const published = selectVisiblePosts(posts, { NODE_ENV: "production" });
    expect(published.map((item) => item.slug)).toEqual([
      "nextjs-rotas-em-go",
      "codigo-ia-gargalo-engenharia",
      "claude-ship-quem-aprova",
      "rsc-mental-model",
    ]);
    expect(published[0]?.date).toBe("2026-12-03");
    expect(draft && draft.date > (published[0]?.date ?? "")).toBe(true);
  });

  it("Deve citar o arquivo e o campo quando o frontmatter é inválido", () => {
    let caught: unknown;
    try {
      parsePostFile(
        FILE,
        mdx(VALID_FRONTMATTER.replace("status: published", "status: archived")),
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ContentValidationError);
    const message = (caught as Error).message;
    expect(message).toContain(FILE);
    expect(message).toContain("status");
  });
});
