// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type CmsDocumentRepository,
  getCmsDocumentRepository,
} from "@/modules/cms/data/document.repository";
import type { CmsConfig } from "@/modules/cms/domain/collection.types";
import type { CmsUser } from "@/modules/cms/domain/document.types";
import { createCmsAuthServiceFromRepository } from "@/modules/cms/services/auth.service";
import { type Cms, createCms } from "@/modules/cms/services/cms";
import { DiskFileStorage } from "@/modules/cms/services/storage";
import { truncateAllTables } from "../../../setup/test-db";

/** Checks whether the disk storage wrote (or removed) the given file. */
async function fileExists(root: string, key: string): Promise<boolean> {
  try {
    await access(path.join(root, key));
    return true;
  } catch {
    return false;
  }
}

process.env.AUTH_SECRET = "cms-test-secret";

const admin: CmsUser = {
  id: "admin-1",
  collection: "_admin",
  email: "admin@blog.dev",
};

const hookCalls: string[] = [];

function testConfig(): CmsConfig {
  return {
    localization: { locales: ["pt", "en"], defaultLocale: "pt" },
    collections: [
      {
        slug: "users",
        auth: { useAPIKey: true, maxLoginAttempts: 2, lockTime: 60_000 },
        fields: [
          { name: "name", type: "text" },
          {
            name: "role",
            type: "select",
            defaultValue: "editor",
            options: [
              { label: "Admin", value: "admin" },
              { label: "Editor", value: "editor" },
            ],
          },
        ],
        access: { create: () => true },
      },
      {
        slug: "categories",
        fields: [{ name: "name", type: "text", required: true }],
        access: { read: () => true },
      },
      {
        slug: "media",
        upload: { mimeTypes: ["image/"], maxFileSize: 100, staticDir: "media" },
        fields: [{ name: "alt", type: "text" }],
        access: { read: () => true },
      },
      {
        slug: "pages",
        versions: { drafts: true, maxPerDoc: 3 },
        defaultSort: "-createdAt",
        access: {
          read: ({ user }) =>
            user ? true : { _status: { equals: "published" } },
        },
        hooks: {
          beforeValidate: [
            ({ data }) => {
              hookCalls.push("beforeValidate");
              return data ? { ...data } : undefined;
            },
          ],
          beforeChange: [
            ({ data }) => {
              hookCalls.push("beforeChange");
              if (data && typeof data.title === "string" && !data.slug) {
                return {
                  ...data,
                  slug: data.title.toLowerCase().replaceAll(/\s+/g, "-"),
                };
              }
              return undefined;
            },
          ],
          afterChange: [
            () => {
              hookCalls.push("afterChange");
            },
          ],
          afterRead: [
            ({ doc }) => {
              hookCalls.push("afterRead");
              return doc ? { ...doc, readHooked: true } : undefined;
            },
          ],
          beforeDelete: [
            () => {
              hookCalls.push("beforeDelete");
            },
          ],
          afterDelete: [
            () => {
              hookCalls.push("afterDelete");
            },
          ],
        },
        fields: [
          { name: "title", type: "text", required: true, localized: true },
          { name: "slug", type: "text", unique: true },
          { name: "views", type: "number", min: 0 },
          {
            name: "secret",
            type: "text",
            access: {
              read: ({ user }) => user?.collection === "_admin",
              update: ({ user }) => user?.collection === "_admin",
            },
          },
          { name: "category", type: "relationship", relationTo: "categories" },
          { name: "cover", type: "upload", relationTo: "media" },
          {
            name: "related",
            type: "relationship",
            relationTo: "pages",
            hasMany: true,
          },
        ],
      },
    ],
    globals: [
      {
        slug: "site-settings",
        fields: [
          { name: "title", type: "text", required: true, localized: true },
          { name: "postsPerPage", type: "number", defaultValue: 10 },
        ],
      },
    ],
  };
}

interface Harness {
  cms: Cms;
  storageRoot: string;
  documents: CmsDocumentRepository;
  auth: ReturnType<typeof createCmsAuthServiceFromRepository>;
}

// Postgres real (globalSetup migra; truncate por teste) + storage em disco
// temporário — nenhum adapter in-memory existe mais no projeto.
function makeHarness(): Harness {
  const storageRoot = mkdtempSync(path.join(tmpdir(), "cms-service-"));
  const documents = getCmsDocumentRepository();
  const cms = createCms(testConfig(), {
    storage: new DiskFileStorage(storageRoot),
  });
  const auth = createCmsAuthServiceFromRepository(cms, documents);
  return { cms, storageRoot, documents, auth };
}

let harness: Harness;

beforeEach(async () => {
  await truncateAllTables();
  harness = makeHarness();
  hookCalls.length = 0;
});

async function createPage(
  data: Record<string, unknown>,
  extra: Partial<Parameters<Cms["create"]>[0]> = {},
): Promise<Record<string, unknown>> {
  const result = await harness.cms.create({
    collection: "pages",
    data,
    user: admin,
    ...extra,
  });
  if (!result.ok) {
    throw new Error(`create falhou: ${JSON.stringify(result)}`);
  }
  return result.data as Record<string, unknown>;
}

describe("Dado o Local API do CMS (CRUD + pipeline)", () => {
  it("Deve rejeitar collection desconhecida em todas as operações", async () => {
    const { cms } = harness;
    expect((await cms.find({ collection: "nope", user: admin })).ok).toBe(
      false,
    );
    const result = await cms.create({
      collection: "nope",
      data: {},
      user: admin,
    });
    expect(result).toEqual({ ok: false, reason: "unknown_collection" });
  });

  it("Deve validar campos required e retornar issues estruturadas", async () => {
    const result = await harness.cms.create({
      collection: "pages",
      data: { views: -1 },
      user: admin,
    });
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === "invalid") {
      const paths = result.issues.map((issue) => issue.path);
      expect(paths).toContain("title");
      expect(paths).toContain("views");
    } else {
      expect.fail("Esperava reason invalid");
    }
  });

  it("Deve criar com defaults, hooks e slug gerado pelo beforeChange", async () => {
    const doc = await createPage({ title: "Minha Página" });
    expect(doc.slug).toBe("minha-página");
    expect(doc._status).toBe("published");
    expect(doc.readHooked).toBe(true);
    expect(hookCalls).toEqual([
      "beforeValidate",
      "beforeChange",
      "afterChange",
      "afterRead",
    ]);
  });

  it("Deve descartar chaves desconhecidas do payload (saneamento)", async () => {
    const doc = await createPage({ title: "Página", hacked: true });
    expect(doc.hacked).toBeUndefined();
  });

  it("Deve aplicar unicidade rejeitando slug repetido, exceto o próprio doc", async () => {
    const first = await createPage({ title: "Página", slug: "pagina" });
    const dup = await harness.cms.create({
      collection: "pages",
      data: { title: "Outra", slug: "pagina" },
      user: admin,
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok && dup.reason === "invalid") {
      expect(dup.issues[0].path).toBe("slug");
    }
    const self = await harness.cms.update({
      collection: "pages",
      id: String(first.id),
      data: { slug: "pagina" },
      user: admin,
    });
    expect(self.ok).toBe(true);
  });

  it("Deve atualizar parcialmente validando o merge e retornar not_found para id inexistente", async () => {
    const doc = await createPage({ title: "Página", views: 1 });
    const updated = await harness.cms.update({
      collection: "pages",
      id: String(doc.id),
      data: { views: 5 },
      user: admin,
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.data.views).toBe(5);
      expect(updated.data.title).toBe("Página");
    }
    const missing = await harness.cms.update({
      collection: "pages",
      id: crypto.randomUUID(),
      data: {},
      user: admin,
    });
    expect(missing).toEqual({ ok: false, reason: "not_found" });
  });

  it("Deve deletar com hooks e limpar versões", async () => {
    const doc = await createPage({ title: "Para deletar" });
    const removed = await harness.cms.delete({
      collection: "pages",
      id: String(doc.id),
      user: admin,
    });
    expect(removed.ok).toBe(true);
    expect(hookCalls).toContain("beforeDelete");
    expect(hookCalls).toContain("afterDelete");
    const versions = await harness.cms.findVersions({
      collection: "pages",
      id: String(doc.id),
      user: admin,
    });
    expect(versions).toEqual({ ok: false, reason: "not_found" });
  });

  it("Deve contar documentos respeitando o where", async () => {
    await createPage({ title: "A", views: 1 });
    await createPage({ title: "B", views: 10 });
    const count = await harness.cms.count({
      collection: "pages",
      user: admin,
      where: { views: { greater_than: 5 } },
    });
    expect(count).toEqual({ ok: true, data: { totalDocs: 1 } });
  });
});

describe("Dado o find com where, sort e paginação", () => {
  it("Deve filtrar, ordenar e paginar com envelope estilo Payload", async () => {
    for (const [title, views] of [
      ["Alpha", 3],
      ["Beta", 1],
      ["Gamma", 2],
    ] as const) {
      await createPage({ title, views, slug: title.toLowerCase() });
    }
    const result = await harness.cms.find({
      collection: "pages",
      user: admin,
      where: { views: { greater_than_equal: 1 } },
      sort: "views",
      limit: 2,
      page: 2,
      depth: 0,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.totalDocs).toBe(3);
      expect(result.data.totalPages).toBe(2);
      expect(result.data.page).toBe(2);
      expect(result.data.hasPrevPage).toBe(true);
      expect(result.data.hasNextPage).toBe(false);
      expect(result.data.docs.map((doc) => doc.title)).toEqual(["Alpha"]);
    }
  });
});

describe("Dado o access control", () => {
  it("Deve negar escrita anônima por padrão e permitir leitura pública configurada", async () => {
    const anonCreate = await harness.cms.create({
      collection: "categories",
      data: { name: "Tech" },
      user: null,
    });
    expect(anonCreate).toEqual({ ok: false, reason: "forbidden" });
    const anonRead = await harness.cms.find({
      collection: "categories",
      user: null,
    });
    expect(anonRead.ok).toBe(true);
  });

  it("Deve aplicar access que retorna Where como filtro de linha", async () => {
    const published = await createPage({ title: "Pública" });
    await createPage({ title: "Rascunho" }, { draft: true });

    const anonList = await harness.cms.find({
      collection: "pages",
      user: null,
      depth: 0,
    });
    expect(anonList.ok).toBe(true);
    if (anonList.ok) {
      expect(anonList.data.docs.map((doc) => doc.title)).toEqual(["Pública"]);
    }

    const draftDoc = await harness.cms.find({
      collection: "pages",
      user: admin,
      where: { _status: { equals: "draft" } },
      depth: 0,
    });
    expect(draftDoc.ok && draftDoc.data.docs).toHaveLength(1);
    if (draftDoc.ok) {
      const anonById = await harness.cms.findById({
        collection: "pages",
        id: String(draftDoc.data.docs[0].id),
        user: null,
      });
      expect(anonById).toEqual({ ok: false, reason: "forbidden" });
      const okById = await harness.cms.findById({
        collection: "pages",
        id: String(published.id),
        user: null,
        depth: 0,
      });
      expect(okById.ok).toBe(true);
    }
  });

  it("Deve respeitar overrideAccess para código de servidor", async () => {
    const result = await harness.cms.create({
      collection: "pages",
      data: { title: "Server-side" },
      overrideAccess: true,
    });
    expect(result.ok).toBe(true);
  });
});

describe("Dado o field-level access", () => {
  it("Deve ocultar campos na leitura e descartar escrita não autorizada", async () => {
    const editor: CmsUser = {
      id: "u1",
      collection: "users",
      email: "e@blog.dev",
    };
    const doc = await createPage({ title: "Com segredo", secret: "s3cr3t" });
    expect(doc.secret).toBe("s3cr3t");

    const asEditor = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: editor,
      depth: 0,
    });
    expect(asEditor.ok).toBe(true);
    if (asEditor.ok) {
      expect(asEditor.data.secret).toBeUndefined();
    }

    const editorWrite = await harness.cms.update({
      collection: "pages",
      id: String(doc.id),
      data: { secret: "hackeado", views: 2 },
      user: editor,
    });
    expect(editorWrite.ok).toBe(true);
    const asAdmin = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      depth: 0,
    });
    if (asAdmin.ok) {
      expect(asAdmin.data.secret).toBe("s3cr3t");
      expect(asAdmin.data.views).toBe(2);
    }
  });
});

describe("Dada a localização", () => {
  it("Deve gravar por locale, ler com fallback e expor 'all'", async () => {
    const doc = await createPage({ title: "Olá" }, { locale: "pt" });
    await harness.cms.update({
      collection: "pages",
      id: String(doc.id),
      data: { title: "Hello" },
      user: admin,
      locale: "en",
    });

    const en = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      locale: "en",
      depth: 0,
    });
    const pt = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      locale: "pt",
      depth: 0,
    });
    const all = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      locale: "all",
      depth: 0,
    });
    expect(en.ok && en.data.title).toBe("Hello");
    expect(pt.ok && pt.data.title).toBe("Olá");
    expect(all.ok && all.data.title).toEqual({ pt: "Olá", en: "Hello" });
  });
});

describe("Dado o populate de relationships", () => {
  it("Deve popular relationship/upload até o depth e manter id quando depth 0", async () => {
    const category = await harness.cms.create({
      collection: "categories",
      data: { name: "Tech" },
      user: admin,
    });
    if (!category.ok) {
      expect.fail("categoria não criada");
    }
    const page = await createPage(
      { title: "Com relação", category: String(category.data.id) },
      { depth: 1 },
    );
    expect((page.category as Record<string, unknown>).name).toBe("Tech");

    const shallow = await harness.cms.findById({
      collection: "pages",
      id: String(page.id),
      user: admin,
      depth: 0,
    });
    expect(shallow.ok && typeof shallow.data.category).toBe("string");
  });

  it("Deve manter o id quando o relacionado não existe ou o acesso é negado", async () => {
    const page = await createPage(
      { title: "Órfã", category: crypto.randomUUID() },
      { depth: 1 },
    );
    expect(typeof page.category).toBe("string");
  });
});

describe("Dados drafts e versions", () => {
  it("Deve criar rascunho com _status draft e mantê-lo fora da leitura pública", async () => {
    const doc = await createPage({ title: "WIP" }, { draft: true });
    expect(doc._status).toBe("draft");
    const anon = await harness.cms.find({ collection: "pages", user: null });
    expect(anon.ok && anon.data.totalDocs).toBe(0);
  });

  it("Deve salvar draft sem tocar o publicado e ler com draft:true", async () => {
    const doc = await createPage({ title: "V1", slug: "v" });
    await harness.cms.update({
      collection: "pages",
      id: String(doc.id),
      data: { title: "V2 rascunho" },
      user: admin,
      draft: true,
    });

    const published = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      depth: 0,
    });
    const draft = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      draft: true,
      depth: 0,
    });
    expect(published.ok && published.data.title).toBe("V1");
    expect(draft.ok && draft.data.title).toBe("V2 rascunho");
    expect(draft.ok && draft.data._status).toBe("draft");
  });

  it("Deve listar versões, podar além do maxPerDoc e restaurar uma versão", async () => {
    const doc = await createPage({ title: "Um" });
    for (const title of ["Dois", "Três", "Quatro"]) {
      await harness.cms.update({
        collection: "pages",
        id: String(doc.id),
        data: { title },
        user: admin,
      });
    }
    const versions = await harness.cms.findVersions({
      collection: "pages",
      id: String(doc.id),
      user: admin,
    });
    expect(versions.ok).toBe(true);
    if (!versions.ok) {
      return;
    }
    expect(versions.data.length).toBe(3);

    const target = versions.data[1];
    const restored = await harness.cms.restoreVersion({
      collection: "pages",
      versionId: target.id,
      user: admin,
    });
    expect(restored.ok).toBe(true);
    const current = await harness.cms.findById({
      collection: "pages",
      id: String(doc.id),
      user: admin,
      depth: 0,
    });
    expect(current.ok && current.data.title).toBe(
      (target.data.title as Record<string, string>).pt,
    );

    const missing = await harness.cms.restoreVersion({
      collection: "pages",
      versionId: crypto.randomUUID(),
      user: admin,
    });
    expect(missing).toEqual({ ok: false, reason: "not_found" });
  });

  it("Deve publicar e despublicar via _status no update", async () => {
    const doc = await createPage({ title: "Pública" });
    await harness.cms.update({
      collection: "pages",
      id: String(doc.id),
      data: { _status: "draft" },
      user: admin,
    });
    const anon = await harness.cms.find({ collection: "pages", user: null });
    expect(anon.ok && anon.data.totalDocs).toBe(0);
  });
});

describe("Dados uploads", () => {
  const file = {
    filename: "Foto Linda.png",
    mimeType: "image/png",
    size: 50,
    buffer: new Uint8Array([1, 2, 3]),
  };

  it("Deve exigir arquivo no create e validar mime e tamanho", async () => {
    const noFile = await harness.cms.create({
      collection: "media",
      data: {},
      user: admin,
    });
    expect(noFile.ok).toBe(false);
    const badMime = await harness.cms.create({
      collection: "media",
      data: {},
      user: admin,
      file: { ...file, mimeType: "application/pdf" },
    });
    expect(badMime.ok).toBe(false);
    const tooBig = await harness.cms.create({
      collection: "media",
      data: {},
      user: admin,
      file: { ...file, size: 200 },
    });
    expect(tooBig.ok).toBe(false);
  });

  it("Deve salvar o arquivo, sanear o nome, deduplicar e preencher os metadados", async () => {
    const first = await harness.cms.create({
      collection: "media",
      data: { alt: "Foto" },
      user: admin,
      file,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }
    expect(first.data.filename).toBe("Foto-Linda.png");
    expect(first.data.url).toBe("/media/Foto-Linda.png");
    expect(first.data.mimeType).toBe("image/png");
    expect(first.data.filesize).toBe(50);
    expect(await fileExists(harness.storageRoot, "media/Foto-Linda.png")).toBe(
      true,
    );

    const second = await harness.cms.create({
      collection: "media",
      data: {},
      user: admin,
      file,
    });
    expect(second.ok && second.data.filename).not.toBe("Foto-Linda.png");

    const removed = await harness.cms.delete({
      collection: "media",
      id: String(first.data.id),
      user: admin,
    });
    expect(removed.ok).toBe(true);
    expect(await fileExists(harness.storageRoot, "media/Foto-Linda.png")).toBe(
      false,
    );
  });
});

describe("Dado o auth de collections", () => {
  async function createUser(): Promise<string> {
    const created = await harness.cms.create({
      collection: "users",
      data: {
        email: "kalleo@blog.dev",
        password: "senha-forte",
        name: "Kalleo",
      },
      user: null,
    });
    if (!created.ok) {
      throw new Error(`usuário não criado: ${JSON.stringify(created)}`);
    }
    return String(created.data.id);
  }

  it("Deve exigir senha no create e nunca expor hash na leitura", async () => {
    const noPassword = await harness.cms.create({
      collection: "users",
      data: { email: "x@blog.dev" },
      user: null,
    });
    expect(noPassword.ok).toBe(false);
    const id = await createUser();
    const doc = await harness.cms.findById({
      collection: "users",
      id,
      user: admin,
      depth: 0,
    });
    expect(doc.ok).toBe(true);
    if (doc.ok) {
      expect(doc.data.hash).toBeUndefined();
      expect(doc.data.password).toBeUndefined();
      expect(doc.data.role).toBe("editor");
    }
  });

  it("Deve logar com credenciais válidas e resolver o usuário pelo token", async () => {
    await createUser();
    const login = await harness.auth.login({
      collection: "users",
      email: "kalleo@blog.dev",
      password: "senha-forte",
    });
    expect(login.ok).toBe(true);
    if (!login.ok) {
      return;
    }
    expect(login.data.user.email).toBe("kalleo@blog.dev");
    const user = await harness.auth.userFromToken(login.data.token);
    expect(user?.collection).toBe("users");
    expect(user?.email).toBe("kalleo@blog.dev");
    expect(await harness.auth.userFromToken("token-inválido")).toBeNull();
  });

  it("Deve travar a conta após exceder as tentativas e destravar após o lockTime", async () => {
    const id = await createUser();
    const attempt = () =>
      harness.auth.login({
        collection: "users",
        email: "kalleo@blog.dev",
        password: "errada!!",
      });
    expect((await attempt()).ok).toBe(false);
    await attempt();
    const locked = await harness.auth.login({
      collection: "users",
      email: "kalleo@blog.dev",
      password: "senha-forte",
    });
    expect(locked).toEqual({ ok: false, reason: "locked" });

    // Sem fake timers contra Postgres real: expira o lock gravando um
    // lockUntil no passado direto no documento (estado server-managed).
    const stored = await harness.documents.findById("users", id);
    expect(stored).toBeDefined();
    if (stored) {
      await harness.documents.update("users", id, {
        ...stored.data,
        lockUntil: new Date(Date.now() - 1000).toISOString(),
      });
    }
    const unlocked = await harness.auth.login({
      collection: "users",
      email: "kalleo@blog.dev",
      password: "senha-forte",
    });
    expect(unlocked.ok).toBe(true);
  });

  it("Deve autenticar por API key regenerável", async () => {
    const id = await createUser();
    expect(await harness.auth.userFromApiKey("users", "qualquer")).toBeNull();
    const regen = await harness.auth.regenerateApiKey("users", id);
    expect(regen.ok).toBe(true);
    if (!regen.ok) {
      return;
    }
    const user = await harness.auth.userFromApiKey("users", regen.apiKey);
    expect(user?.id).toBe(id);
    expect(
      await harness.auth.regenerateApiKey("users", crypto.randomUUID()),
    ).toEqual({ ok: false });
    expect(await harness.auth.regenerateApiKey("categories", id)).toEqual({
      ok: false,
    });
  });

  it("Deve recusar login em collection sem auth ou inexistente", async () => {
    expect(
      await harness.auth.login({
        collection: "categories",
        email: "a@b.c",
        password: "x",
      }),
    ).toEqual({ ok: false, reason: "not_auth_collection" });
    expect(
      await harness.auth.login({
        collection: "nope",
        email: "a@b.c",
        password: "x",
      }),
    ).toEqual({ ok: false, reason: "unknown_collection" });
    expect(
      await harness.auth.login({
        collection: "users",
        email: "ninguem@blog.dev",
        password: "x",
      }),
    ).toEqual({ ok: false, reason: "invalid_credentials" });
  });
});

describe("Dados os globals", () => {
  it("Deve retornar shape vazio antes do primeiro update e validar o update", async () => {
    const empty = await harness.cms.findGlobal({
      slug: "site-settings",
      user: admin,
    });
    expect(empty.ok).toBe(true);
    if (empty.ok) {
      expect(empty.data.globalType).toBe("site-settings");
      expect(empty.data.title).toBeUndefined();
    }

    const invalid = await harness.cms.updateGlobal({
      slug: "site-settings",
      data: { postsPerPage: "dez" },
      user: admin,
    });
    expect(invalid.ok).toBe(false);

    const updated = await harness.cms.updateGlobal({
      slug: "site-settings",
      data: { title: "Meu Blog" },
      user: admin,
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.data.title).toBe("Meu Blog");
      expect(updated.data.postsPerPage).toBe(10);
    }

    const read = await harness.cms.findGlobal({
      slug: "site-settings",
      user: admin,
      locale: "en",
    });
    expect(read.ok && read.data.title).toBe("Meu Blog");
  });

  it("Deve negar acesso anônimo por padrão e rejeitar global desconhecido", async () => {
    expect(
      await harness.cms.findGlobal({ slug: "site-settings", user: null }),
    ).toEqual({ ok: false, reason: "forbidden" });
    expect(await harness.cms.findGlobal({ slug: "nope", user: admin })).toEqual(
      { ok: false, reason: "unknown_global" },
    );
    expect(
      await harness.cms.updateGlobal({ slug: "nope", data: {}, user: admin }),
    ).toEqual({ ok: false, reason: "unknown_global" });
  });
});
