import { describe, expect, it } from "vitest";
import type { Field } from "@/modules/cms/domain/field.types";
import {
  applyDefaults,
  sanitizeData,
  validateFields,
} from "@/modules/cms/domain/validation";

const fields: readonly Field[] = [
  { name: "title", type: "text", required: true, minLength: 3, maxLength: 20 },
  { name: "email", type: "email" },
  { name: "views", type: "number", min: 0, max: 100 },
  { name: "featured", type: "checkbox", defaultValue: false },
  { name: "publishedAt", type: "date" },
  {
    name: "status",
    type: "select",
    options: [
      { label: "Rascunho", value: "draft" },
      { label: "Publicado", value: "published" },
    ],
  },
  {
    name: "tags",
    type: "select",
    hasMany: true,
    options: [
      { label: "CMS", value: "cms" },
      { label: "TS", value: "ts" },
    ],
  },
  { name: "author", type: "relationship", relationTo: "users" },
  { name: "related", type: "relationship", relationTo: "pages", hasMany: true },
  {
    name: "gallery",
    type: "array",
    minRows: 1,
    maxRows: 2,
    fields: [{ name: "caption", type: "text", required: true }],
  },
  {
    name: "meta",
    type: "group",
    fields: [{ name: "description", type: "textarea", maxLength: 10 }],
  },
  {
    name: "layout",
    type: "blocks",
    blocks: [
      {
        slug: "hero",
        fields: [{ name: "heading", type: "text", required: true }],
      },
    ],
  },
  { name: "extra", type: "json" },
];

function issuesFor(data: Record<string, unknown>): readonly string[] {
  return validateFields(fields, data).map((issue) => issue.path);
}

describe("Dada a validação config-driven de documentos", () => {
  it("Deve aceitar um documento completo quando todos os campos são válidos", () => {
    const issues = validateFields(fields, {
      title: "Um título",
      email: "kalleo@blog.dev",
      views: 42,
      featured: true,
      publishedAt: "2026-07-01T00:00:00.000Z",
      status: "draft",
      tags: ["cms"],
      author: "user-1",
      related: ["page-1", "page-2"],
      gallery: [{ caption: "Foto" }],
      meta: { description: "curto" },
      layout: [{ blockType: "hero", heading: "Olá" }],
      extra: { anything: true },
    });
    expect(issues).toEqual([]);
  });

  it("Deve exigir campos required quando ausentes ou vazios", () => {
    expect(issuesFor({})).toContain("title");
    expect(issuesFor({ title: "" })).toContain("title");
    expect(issuesFor({ title: null })).toContain("title");
  });

  it("Deve pular required de campos ausentes quando partial é true", () => {
    const issues = validateFields(fields, { views: 10 }, { partial: true });
    expect(issues).toEqual([]);
  });

  it("Deve validar limites de texto e número quando fora da faixa", () => {
    expect(issuesFor({ title: "ab" })).toContain("title");
    expect(issuesFor({ title: "x".repeat(21) })).toContain("title");
    expect(issuesFor({ title: "válido", views: -1 })).toContain("views");
    expect(issuesFor({ title: "válido", views: 101 })).toContain("views");
    expect(issuesFor({ title: "válido", views: "10" })).toContain("views");
  });

  it("Deve validar email, date, checkbox e select quando malformados", () => {
    expect(issuesFor({ title: "válido", email: "nope" })).toContain("email");
    expect(issuesFor({ title: "válido", publishedAt: "ontem" })).toContain(
      "publishedAt",
    );
    expect(issuesFor({ title: "válido", featured: "sim" })).toContain(
      "featured",
    );
    expect(issuesFor({ title: "válido", status: "archived" })).toContain(
      "status",
    );
    expect(issuesFor({ title: "válido", tags: "cms" })).toContain("tags");
    expect(issuesFor({ title: "válido", tags: ["python"] })).toContain("tags");
  });

  it("Deve validar relationships como id ou lista de ids", () => {
    expect(issuesFor({ title: "válido", author: 7 })).toContain("author");
    expect(issuesFor({ title: "válido", related: "page-1" })).toContain(
      "related",
    );
    expect(issuesFor({ title: "válido", related: [1] })).toContain("related");
  });

  it("Deve validar arrays aninhados com caminho por índice", () => {
    const issues = validateFields(fields, {
      title: "válido",
      gallery: [{ caption: "ok" }, {}],
    });
    expect(issues.map((issue) => issue.path)).toContain("gallery.1.caption");
    expect(issuesFor({ title: "válido", gallery: [] })).toContain("gallery");
    expect(
      issuesFor({
        title: "válido",
        gallery: [{ caption: "a" }, { caption: "b" }, { caption: "c" }],
      }),
    ).toContain("gallery");
    expect(issuesFor({ title: "válido", gallery: "nope" })).toContain(
      "gallery",
    );
    expect(issuesFor({ title: "válido", gallery: ["nope"] })).toContain(
      "gallery.0",
    );
  });

  it("Deve validar groups e blocks aninhados", () => {
    expect(
      issuesFor({ title: "válido", meta: { description: "x".repeat(11) } }),
    ).toContain("meta.description");
    expect(issuesFor({ title: "válido", meta: "nope" })).toContain("meta");
    const blockIssues = validateFields(fields, {
      title: "válido",
      layout: [{ blockType: "hero" }, { blockType: "cta" }, { nope: 1 }],
    }).map((issue) => issue.path);
    expect(blockIssues).toContain("layout.0.heading");
    expect(blockIssues).toContain("layout.1");
    expect(blockIssues).toContain("layout.2");
  });

  it("Deve rodar o validate customizado apenas quando o tipo é válido", () => {
    const custom: readonly Field[] = [
      {
        name: "slug",
        type: "text",
        validate: (value) =>
          typeof value === "string" && /^[a-z-]+$/.test(value)
            ? true
            : "Apenas kebab-case",
      },
    ];
    expect(validateFields(custom, { slug: "meu-slug" })).toEqual([]);
    expect(validateFields(custom, { slug: "Meu Slug" })).toEqual([
      { path: "slug", message: "Apenas kebab-case" },
    ]);
  });
});

describe("Dado o saneamento e os defaults config-driven", () => {
  it("Deve remover chaves desconhecidas recursivamente", () => {
    const sanitized = sanitizeData(fields, {
      title: "ok",
      hacker: "payload",
      meta: { description: "d", injected: true },
      gallery: [{ caption: "c", injected: true }, "raw"],
      layout: [
        { blockType: "hero", heading: "h", injected: true },
        { blockType: "ghost", x: 1 },
        "raw",
      ],
    });
    expect(sanitized).toEqual({
      title: "ok",
      meta: { description: "d" },
      gallery: [{ caption: "c" }, "raw"],
      layout: [
        { blockType: "hero", heading: "h" },
        { blockType: "ghost", x: 1 },
        "raw",
      ],
    });
  });

  it("Deve aplicar defaultValue (inclusive função) sem sobrescrever valores", () => {
    const withDefaults = applyDefaults(
      [
        { name: "featured", type: "checkbox", defaultValue: false },
        { name: "token", type: "text", defaultValue: () => "gerado" },
        {
          name: "meta",
          type: "group",
          fields: [{ name: "lang", type: "text", defaultValue: "pt" }],
        },
      ],
      { featured: true },
    );
    expect(withDefaults).toEqual({
      featured: true,
      token: "gerado",
      meta: { lang: "pt" },
    });
  });
});
