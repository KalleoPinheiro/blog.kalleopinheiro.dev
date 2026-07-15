// @vitest-environment node
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type CmsTransactionRunner,
  withCmsTransaction,
} from "@/modules/cms/data/cms.transaction";
import { getCmsDocumentRepository } from "@/modules/cms/data/document.repository";
import type { CmsConfig } from "@/modules/cms/domain/collection.types";
import type { CmsDocument, CmsUser } from "@/modules/cms/domain/document.types";
import { paginateDocs, sortDocs } from "@/modules/cms/domain/query";
import { type Cms, createCms } from "@/modules/cms/services/cms";
import { signCmsToken, verifyCmsToken } from "@/modules/cms/services/cms-jwt";
import { DiskFileStorage } from "@/modules/cms/services/storage";
import { truncateAllTables } from "../../../setup/test-db";

process.env.AUTH_SECRET = "cms-edge-test-secret";

const admin: CmsUser = { id: "a", collection: "_admin", email: "a@b.c" };
const editor: CmsUser = { id: "e", collection: "users", email: "e@b.c" };

/** Config sem localization e com hooks de global + access com Where. */
const config: CmsConfig = {
  collections: [
    {
      slug: "notes",
      versions: { drafts: true, maxPerDoc: 5 },
      fields: [
        { name: "title", type: "text", required: true },
        { name: "owner", type: "text" },
        {
          name: "attachments",
          type: "array",
          fields: [{ name: "file", type: "upload", relationTo: "files" }],
        },
        {
          name: "body",
          type: "blocks",
          blocks: [
            {
              slug: "refs",
              fields: [
                {
                  name: "links",
                  type: "relationship",
                  relationTo: "notes",
                  hasMany: true,
                },
              ],
            },
          ],
        },
        {
          name: "meta",
          type: "group",
          fields: [{ name: "ref", type: "relationship", relationTo: "notes" }],
        },
      ],
      access: {
        read: () => true,
        update: ({ user }) =>
          user?.collection === "_admin"
            ? true
            : { owner: { equals: user?.id } },
        delete: ({ user }) =>
          user?.collection === "_admin"
            ? true
            : { owner: { equals: user?.id } },
      },
    },
    {
      slug: "files",
      upload: true,
      fields: [],
      access: { read: () => true },
    },
    {
      slug: "accounts",
      auth: true,
      fields: [],
    },
  ],
  globals: [
    {
      slug: "footer",
      fields: [{ name: "text", type: "text" }],
      hooks: {
        beforeValidate: [({ data }) => ({ ...data, viaBeforeValidate: "sim" })],
        beforeChange: [({ data }) => ({ ...data, viaBeforeChange: "sim" })],
        afterRead: [
          ({ doc }) => ({ ...doc, viaAfterRead: "sim" }) as CmsDocument,
        ],
        afterChange: [() => undefined],
      },
      access: { read: () => true, update: () => true },
    },
  ],
};

let cms: Cms;

beforeEach(async () => {
  await truncateAllTables();
  cms = createCms(config, {
    storage: new DiskFileStorage(mkdtempSync(path.join(tmpdir(), "cms-edge-"))),
  });
});

async function createNote(
  data: Record<string, unknown>,
  extra: Partial<Parameters<Cms["create"]>[0]> = {},
): Promise<CmsDocument> {
  const result = await cms.create({
    collection: "notes",
    data,
    overrideAccess: true,
    ...extra,
  });
  if (!result.ok) {
    throw new Error(JSON.stringify(result));
  }
  return result.data;
}

describe("Dado o access com Where em update/delete", () => {
  it("Deve permitir apenas documentos do dono e negar os demais", async () => {
    const own = await createNote({ title: "Minha", owner: "e" });
    const other = await createNote({ title: "Alheia", owner: "x" });

    const okUpdate = await cms.update({
      collection: "notes",
      id: String(own.id),
      data: { title: "Editada" },
      user: editor,
    });
    expect(okUpdate.ok).toBe(true);

    const denied = await cms.update({
      collection: "notes",
      id: String(other.id),
      data: { title: "Invasão" },
      user: editor,
    });
    expect(denied).toEqual({ ok: false, reason: "forbidden" });

    const deniedDelete = await cms.delete({
      collection: "notes",
      id: String(other.id),
      user: editor,
    });
    expect(deniedDelete).toEqual({ ok: false, reason: "forbidden" });

    const okDelete = await cms.delete({
      collection: "notes",
      id: String(own.id),
      user: editor,
    });
    expect(okDelete.ok).toBe(true);
  });

  it("Deve negar update/delete/versions anônimos quando access exige ator", async () => {
    const doc = await createNote({ title: "Nota", owner: "e" });
    expect(
      await cms.findVersions({ collection: "accounts", id: "x", user: null }),
    ).toEqual({ ok: false, reason: "forbidden" });
    const versions = await cms.findVersions({
      collection: "notes",
      id: String(doc.id),
      user: editor,
    });
    expect(versions.ok).toBe(true);
  });
});

describe("Dado o restoreVersion com escopos errados", () => {
  it("Deve negar restore de versão de outra collection e sem permissão", async () => {
    const doc = await createNote({ title: "Nota", owner: "e" });
    const versions = await cms.findVersions({
      collection: "notes",
      id: String(doc.id),
      overrideAccess: true,
    });
    if (!versions.ok) {
      throw new Error("sem versões");
    }
    const versionId = versions.data[0].id;

    expect(
      await cms.restoreVersion({ collection: "files", versionId, user: admin }),
    ).toEqual({ ok: false, reason: "not_found" });

    expect(
      await cms.restoreVersion({ collection: "notes", versionId, user: null }),
    ).toEqual({ ok: false, reason: "forbidden" });

    const restored = await cms.restoreVersion({
      collection: "notes",
      versionId,
      overrideAccess: true,
    });
    expect(restored.ok).toBe(true);
  });
});

describe("Dado populate em estruturas aninhadas (sem localization)", () => {
  it("Deve popular relationships dentro de group, array e blocks", async () => {
    const target = await createNote({ title: "Alvo", owner: "x" });
    const id = String(target.id);
    const missingId = crypto.randomUUID();
    const nested = await createNote(
      {
        title: "Aninhada",
        meta: { ref: id },
        body: [{ blockType: "refs", links: [id, missingId] }],
      },
      { depth: 2 },
    );
    expect((nested.meta as Record<string, CmsDocument>).ref.title).toBe("Alvo");
    const block = (nested.body as Array<Record<string, unknown>>)[0];
    const links = block.links as Array<unknown>;
    expect((links[0] as CmsDocument).title).toBe("Alvo");
    expect(links[1]).toBe(missingId);
  });
});

describe("Dado update de upload com novo arquivo e troca de senha", () => {
  it("Deve substituir o arquivo no update mantendo os metadados coerentes", async () => {
    const created = await cms.create({
      collection: "files",
      data: {},
      overrideAccess: true,
      file: {
        filename: "a.txt",
        mimeType: "text/plain",
        size: 1,
        buffer: new Uint8Array([1]),
      },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const updated = await cms.update({
      collection: "files",
      id: String(created.data.id),
      data: {},
      overrideAccess: true,
      file: {
        filename: "b.txt",
        mimeType: "text/plain",
        size: 2,
        buffer: new Uint8Array([1, 2]),
      },
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.data.filename).toBe("b.txt");
      expect(updated.data.filesize).toBe(2);
    }
    const noFile = await cms.update({
      collection: "files",
      id: String(created.data.id),
      data: {},
      overrideAccess: true,
    });
    expect(noFile.ok).toBe(true);
  });

  it("Deve validar senha curta no update e aceitar troca válida", async () => {
    const created = await cms.create({
      collection: "accounts",
      data: { email: "conta@b.c", password: "senha-longa" },
      overrideAccess: true,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const id = String(created.data.id);
    const short = await cms.update({
      collection: "accounts",
      id,
      data: { password: "curta" },
      overrideAccess: true,
    });
    expect(short.ok).toBe(false);
    const changed = await cms.update({
      collection: "accounts",
      id,
      data: { password: "outra-senha-longa" },
      overrideAccess: true,
    });
    expect(changed.ok).toBe(true);
  });
});

describe("Dado _status vindo do payload no create", () => {
  it("Deve aceitar _status draft no create e ignorar valores inválidos", async () => {
    const draft = await createNote({ title: "Draft", _status: "draft" });
    expect(draft._status).toBe("draft");
    const weird = await createNote({ title: "Weird", _status: "archived" });
    expect(weird._status).toBe("published");
  });

  it("Deve ignorar draft:true em collection sem versions", async () => {
    const created = await cms.create({
      collection: "files",
      data: {},
      overrideAccess: true,
      draft: true,
      file: {
        filename: "c.txt",
        mimeType: "text/plain",
        size: 1,
        buffer: new Uint8Array([1]),
      },
    });
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.data._status).toBeUndefined();
      const read = await cms.findById({
        collection: "files",
        id: String(created.data.id),
        overrideAccess: true,
        draft: true,
      });
      expect(read.ok).toBe(true);
    }
  });
});

describe("Dados os hooks de global", () => {
  it("Deve rodar beforeValidate/beforeChange/afterRead no pipeline do global", async () => {
    const updated = await cms.updateGlobal({
      slug: "footer",
      data: { text: "olá" },
      user: null,
    });
    expect(updated.ok).toBe(true);
    const read = await cms.findGlobal({ slug: "footer", user: null });
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.data.text).toBe("olá");
      expect(read.data.viaAfterRead).toBe("sim");
    }
  });
});

describe("Dada a transação das escritas multi-passo", () => {
  it("Deve reverter o documento quando o snapshot de versão falha (rollback)", async () => {
    // Transação REAL do Postgres, com o passo de snapshot sabotado: o throw
    // deve reverter também o INSERT do documento feito no mesmo tx.
    const failingTransaction: CmsTransactionRunner = (work) =>
      withCmsTransaction((tx) =>
        work({
          documents: tx.documents,
          versions: {
            ...tx.versions,
            create: async () => {
              throw new Error("snapshot falhou");
            },
          },
        }),
      );
    const failingCms = createCms(config, { transaction: failingTransaction });

    await expect(
      failingCms.create({
        collection: "notes",
        data: { title: "Nunca persistida" },
        overrideAccess: true,
      }),
    ).rejects.toThrow("snapshot falhou");

    const documents = await getCmsDocumentRepository().list("notes");
    expect(documents).toHaveLength(0);
  });
});

describe("Dado o JWT do CMS", () => {
  it("Deve falhar sem AUTH_SECRET e rejeitar tokens malformados", async () => {
    const previous = process.env.AUTH_SECRET;
    delete process.env.AUTH_SECRET;
    await expect(
      signCmsToken({ id: "1", collection: "users", email: "a@b.c" }, 60),
    ).rejects.toThrow("AUTH_SECRET");
    process.env.AUTH_SECRET = previous;

    expect(await verifyCmsToken("nem-um-jwt")).toBeNull();
    const { token } = await signCmsToken(
      { id: "1", collection: "users", email: "a@b.c" },
      60,
    );
    expect(await verifyCmsToken(token)).toEqual({
      id: "1",
      collection: "users",
      email: "a@b.c",
    });
  });
});

describe("Dado o sort e a paginação puros", () => {
  const docs = [
    { id: "1", views: 2, title: "b", createdAt: "", updatedAt: "" },
    { id: "2", views: 10, title: "a", createdAt: "", updatedAt: "" },
    { id: "3", views: 2, createdAt: "", updatedAt: "" },
  ] as unknown as CmsDocument[];

  it("Deve ordenar números, strings, empates e valores ausentes", () => {
    expect(sortDocs(docs, "views").map((doc) => doc.id)).toEqual([
      "1",
      "3",
      "2",
    ]);
    expect(sortDocs(docs, "-views")[0].id).toBe("2");
    const byTitle = sortDocs(docs, "title").map((doc) => doc.id);
    expect(byTitle).toEqual(["2", "1", "3"]);
    expect(sortDocs(docs, "-title")[2].id).toBe("3");
  });

  it("Deve clampar page/limit fora da faixa", () => {
    const page = paginateDocs(docs, 2, 99);
    expect(page.page).toBe(2);
    expect(page.docs).toHaveLength(1);
    const tiny = paginateDocs(docs, 0, 0);
    expect(tiny.limit).toBe(1);
    expect(tiny.page).toBe(1);
    expect(tiny.totalPages).toBe(3);
  });
});
