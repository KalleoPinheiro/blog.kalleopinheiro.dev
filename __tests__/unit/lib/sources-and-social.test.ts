import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ContentValidationError } from "@/lib/content/schema";
import { validateSocialCompanions } from "@/lib/content/social";
import { loadSourcesFile, parseSources } from "@/lib/content/sources";

describe("Dado content/sources.yml", () => {
  it("Deve listar os feeds e as contas que o radar externo usa", () => {
    // Act
    const sources = loadSourcesFile(
      path.join(process.cwd(), "content", "sources.yml"),
    );

    // Assert
    expect(sources.feeds.labs).toContain("https://openai.com/news/rss.xml");
    expect(sources.feeds.labs).toContain(
      "https://deepmind.google/blog/rss.xml",
    );
    expect(sources.feeds.cloud).toContain(
      "https://aws.amazon.com/blogs/machine-learning/feed/",
    );
    expect(sources.feeds.dev_platforms).toContain("https://vercel.com/atom");
    expect(sources.feeds.eng_blogs).toContain(
      "https://martinfowler.com/feed.atom",
    );
    expect(sources.feeds.curation).toContain(
      "https://hnrss.org/frontpage?points=200",
    );
    expect(sources.x_accounts).toEqual([
      "OpenAI",
      "AnthropicAI",
      "GoogleDeepMind",
      "awscloud",
      "vercel",
      "github",
      "nextjs",
      "reactjs",
    ]);
  });

  it("Deve rejeitar uma URL que não é http(s)", () => {
    expect(() =>
      parseSources(`
feeds:
  labs: ["ftp://example.com/rss"]
  cloud: ["https://example.com/a"]
  dev_platforms: ["https://example.com/b"]
  eng_blogs: ["https://example.com/c"]
  curation: ["https://example.com/d"]
x_accounts: ["OpenAI"]
`),
    ).toThrow(ContentValidationError);
    expect(() =>
      parseSources(`
feeds:
  labs: ["notaurl"]
  cloud: ["https://example.com/a"]
  dev_platforms: ["https://example.com/b"]
  eng_blogs: ["https://example.com/c"]
  curation: ["https://example.com/d"]
x_accounts: ["OpenAI"]
`),
    ).toThrow(/expected an http/);
  });
});

describe("Dado content/social", () => {
  it("Deve aceitar linkedin.md e x-thread.md de um slug existente", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "social-"));
    mkdirSync(path.join(dir, "rsc-mental-model"));
    writeFileSync(path.join(dir, "rsc-mental-model", "linkedin.md"), "oi");
    writeFileSync(path.join(dir, "README.md"), "# Versões sociais\n");

    expect(
      validateSocialCompanions(dir, new Set(["rsc-mental-model"])),
    ).toEqual([]);
    rmSync(dir, { recursive: true, force: true });
  });

  it("Deve apontar slug desconhecido e arquivo fora da convenção", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "social-"));
    mkdirSync(path.join(dir, "fantasma"));
    writeFileSync(path.join(dir, "fantasma", "notas.txt"), "oi");

    const errors = validateSocialCompanions(dir, new Set(["rsc-mental-model"]));
    expect(errors.join("\n")).toContain("fantasma");
    expect(errors.join("\n")).toContain("notas.txt");
    rmSync(dir, { recursive: true, force: true });
  });

  it("Deve exigir linkedin.md e x-thread.md quando o post está publicado", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "social-req-"));
    mkdirSync(path.join(dir, "rsc-mental-model"));
    writeFileSync(path.join(dir, "rsc-mental-model", "linkedin.md"), "oi");

    const errors = validateSocialCompanions(
      dir,
      new Set(["rsc-mental-model", "rascunho-oculto"]),
      new Set(["rsc-mental-model"]),
    );
    expect(errors).toEqual([
      "content/social/rsc-mental-model/x-thread.md: required for a published post",
    ]);
    rmSync(dir, { recursive: true, force: true });
  });

  it("Deve ignorar a pasta quando ela ainda não existe", () => {
    expect(
      validateSocialCompanions(
        path.join(tmpdir(), "social-ausente-990e"),
        new Set(),
      ),
    ).toEqual([]);
  });
});
