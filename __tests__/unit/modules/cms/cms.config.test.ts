// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { cmsConfig } from "@/modules/cms/cms.config";
import type { CmsUser } from "@/modules/cms/domain/document.types";
import { getCmsInstance } from "@/modules/cms/instance";
import { createCms } from "@/modules/cms/services/cms";
import { truncateAllTables } from "../../../setup/test-db";

process.env.AUTH_SECRET = "cms-config-test-secret";

beforeEach(async () => {
  await truncateAllTables();
});

const blogAdmin: CmsUser = {
  id: "admin-1",
  collection: "_admin",
  email: "admin@blog.dev",
};
const cmsAdmin: CmsUser = {
  id: "u-admin",
  collection: "users",
  email: "a@blog.dev",
  role: "admin",
};
const editor: CmsUser = {
  id: "u-editor",
  collection: "users",
  email: "e@blog.dev",
  role: "editor",
};

function makeCms() {
  // Fábricas reais (Postgres) — o banco é truncado a cada teste.
  return createCms(cmsConfig);
}

describe("Dado o cms.config real do site", () => {
  it("Deve compartilhar a mesma instância via getCmsInstance (singleton)", () => {
    const first = getCmsInstance();
    expect(getCmsInstance()).toBe(first);
    expect(first.cms.collection("pages")?.slug).toBe("pages");
    expect(first.cms.global("site-settings")?.slug).toBe("site-settings");
  });

  it("Deve negar escrita anônima e aceitar editores nas categories", async () => {
    const cms = makeCms();
    expect(
      (await cms.create({ collection: "categories", data: {}, user: null })).ok,
    ).toBe(false);

    const badSlug = await cms.create({
      collection: "categories",
      data: { name: "Tech", slug: "Tech!" },
      user: editor,
    });
    expect(badSlug.ok).toBe(false);

    const created = await cms.create({
      collection: "categories",
      data: { name: "Tech", slug: `tech-${Date.now()}` },
      user: editor,
    });
    expect(created.ok).toBe(true);
  });

  it("Deve gerar slug automático com acentos removidos nas pages", async () => {
    const cms = makeCms();
    const created = await cms.create({
      collection: "pages",
      data: { title: `Educação & Código ${Date.now()}` },
      user: editor,
    });
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.data.slug).toMatch(/^educacao-codigo-\d+$/);
      expect(created.data._status).toBe("published");
    }
  });

  it("Deve esconder rascunhos do público e mostrá-los a editores", async () => {
    const cms = makeCms();
    const marker = `draft-${Date.now()}`;
    await cms.create({
      collection: "pages",
      data: { title: "Rascunho", slug: marker },
      user: editor,
      draft: true,
    });
    const anon = await cms.find({
      collection: "pages",
      user: null,
      where: { slug: { equals: marker } },
    });
    expect(anon.ok && anon.data.totalDocs).toBe(0);
    const asEditor = await cms.find({
      collection: "pages",
      user: editor,
      where: { slug: { equals: marker } },
    });
    expect(asEditor.ok && asEditor.data.totalDocs).toBe(1);
  });

  it("Deve restringir role a admins e leitura de users ao próprio doc", async () => {
    const cms = makeCms();
    const created = await cms.create({
      collection: "users",
      data: {
        email: `u${Date.now()}@blog.dev`,
        password: "senha-forte",
        name: "User",
        role: "admin",
      },
      user: editor,
    });
    // editor não pode criar users (admin-only)
    expect(created).toEqual({ ok: false, reason: "forbidden" });

    const byAdmin = await cms.create({
      collection: "users",
      data: {
        email: `u${Date.now()}@blog.dev`,
        password: "senha-forte",
        name: "User",
        role: "admin",
      },
      user: cmsAdmin,
    });
    expect(byAdmin.ok).toBe(true);

    // a sessão admin do blog (_admin) também pode administrar users
    const byBlogAdmin = await cms.create({
      collection: "users",
      data: {
        email: `self${Date.now()}@blog.dev`,
        password: "senha-forte",
        name: "Self",
      },
      user: blogAdmin,
    });
    expect(byBlogAdmin.ok).toBe(true);

    const list = await cms.find({
      collection: "users",
      user: editor,
      depth: 0,
    });
    expect(list.ok).toBe(true);
    if (list.ok) {
      // o Where de leitura restringe a lista ao próprio usuário (inexistente aqui)
      expect(list.data.totalDocs).toBe(0);
    }
  });

  it("Deve validar mime das mídias e permitir escrita apenas autenticada", async () => {
    const cms = makeCms();
    const file = {
      filename: "nota.txt",
      mimeType: "text/plain",
      size: 3,
      buffer: new Uint8Array([1, 2, 3]),
    };
    const rejected = await cms.create({
      collection: "media",
      data: {},
      user: editor,
      file,
    });
    expect(rejected.ok).toBe(false);
    const pdf = await cms.create({
      collection: "media",
      data: { alt: "Doc" },
      user: editor,
      file: { ...file, filename: "doc.pdf", mimeType: "application/pdf" },
    });
    expect(pdf.ok).toBe(true);
  });

  it("Deve permitir update do global apenas a admins e leitura pública", async () => {
    const cms = makeCms();
    expect(
      (
        await cms.updateGlobal({
          slug: "site-settings",
          data: { siteTitle: "X" },
          user: editor,
        })
      ).ok,
    ).toBe(false);
    const updated = await cms.updateGlobal({
      slug: "site-settings",
      data: { siteTitle: "Blog do Kalleo" },
      user: cmsAdmin,
    });
    expect(updated.ok).toBe(true);
    const read = await cms.findGlobal({ slug: "site-settings", user: null });
    expect(read.ok && read.data.siteTitle).toBe("Blog do Kalleo");
  });
});
