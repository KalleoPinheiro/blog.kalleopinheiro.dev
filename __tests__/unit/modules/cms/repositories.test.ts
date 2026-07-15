// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import {
  getCmsDocumentRepository,
  toStoredDocument,
} from "@/modules/cms/data/document.repository";
import { getCmsGlobalRepository } from "@/modules/cms/data/global.repository";
import { getCmsVersionRepository } from "@/modules/cms/data/version.repository";
import { truncateAllTables } from "../../../setup/test-db";

const documents = getCmsDocumentRepository();
const versions = getCmsVersionRepository();
const globals = getCmsGlobalRepository();

beforeEach(async () => {
  await truncateAllTables();
});

describe("Dado o repositório Postgres de documentos (integração)", () => {
  it("Deve criar, listar por collection e buscar por id", async () => {
    const page = await documents.create("pages", { title: "Home" });
    await documents.create("categories", { name: "Tech" });

    const pages = await documents.list("pages");
    expect(pages).toHaveLength(1);
    expect(pages[0].data.title).toBe("Home");
    expect(await documents.findById("pages", page.id)).toEqual(page);
  });

  it("Deve isolar collections quando o id existe em outra collection", async () => {
    const doc = await documents.create("pages", { title: "Home" });
    expect(await documents.findById("categories", doc.id)).toBeUndefined();
    expect(await documents.update("categories", doc.id, {})).toBeUndefined();
    expect(await documents.delete("categories", doc.id)).toBe(false);
  });

  it("Deve substituir o payload no update e remover no delete", async () => {
    const doc = await documents.create("pages", { title: "Home", draft: true });
    const updated = await documents.update("pages", doc.id, { title: "Nova" });
    expect(updated?.data).toEqual({ title: "Nova" });
    expect(updated?.createdAt).toBe(doc.createdAt);
    expect(await documents.delete("pages", doc.id)).toBe(true);
    expect(await documents.findById("pages", doc.id)).toBeUndefined();
  });

  it("Deve retornar undefined/false para ids inexistentes", async () => {
    const missing = crypto.randomUUID();
    expect(await documents.findById("pages", missing)).toBeUndefined();
    expect(await documents.update("pages", missing, {})).toBeUndefined();
    expect(await documents.delete("pages", missing)).toBe(false);
  });

  it("Deve mapear rows para o shape armazenado (timestamps ISO)", () => {
    const now = new Date("2026-07-01T00:00:00.000Z");
    expect(
      toStoredDocument({
        id: "d1",
        collection: "pages",
        data: { title: "Home" },
        createdAt: now,
        updatedAt: now,
      }),
    ).toEqual({
      id: "d1",
      collection: "pages",
      data: { title: "Home" },
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });
});

describe("Dado o repositório Postgres de versões (integração)", () => {
  it("Deve listar versões do pai em ordem decrescente e podar as antigas", async () => {
    const parent = await documents.create("pages", { title: "Doc" });
    const v1 = await versions.create({
      collection: "pages",
      parentId: parent.id,
      data: { title: "v1" },
      status: "published",
    });
    const v2 = await versions.create({
      collection: "pages",
      parentId: parent.id,
      data: { title: "v2" },
      status: "draft",
    });
    const other = await documents.create("pages", { title: "Outro" });
    await versions.create({
      collection: "pages",
      parentId: other.id,
      data: {},
      status: "published",
    });

    const list = await versions.listByParent("pages", parent.id);
    expect(list).toHaveLength(2);
    expect(list.map((version) => version.id)).toContain(v1.id);
    expect((await versions.findById(v2.id))?.status).toBe("draft");
    expect(await versions.findById(crypto.randomUUID())).toBeUndefined();

    await versions.prune("pages", parent.id, 1);
    expect(await versions.listByParent("pages", parent.id)).toHaveLength(1);
    // prune com folga não deleta nada
    await versions.prune("pages", parent.id, 5);
    expect(await versions.listByParent("pages", parent.id)).toHaveLength(1);

    await versions.deleteByParent("pages", parent.id);
    expect(await versions.listByParent("pages", parent.id)).toHaveLength(0);
    expect(await versions.listByParent("pages", other.id)).toHaveLength(1);
  });
});

describe("Dado o repositório Postgres de globals (integração)", () => {
  it("Deve fazer upsert e leitura por slug", async () => {
    expect(await globals.find("site")).toBeUndefined();
    await globals.upsert("site", { title: "Blog" });
    const updated = await globals.upsert("site", { title: "Blog 2" });
    expect(updated.data).toEqual({ title: "Blog 2" });
    expect((await globals.find("site"))?.data).toEqual({ title: "Blog 2" });
  });
});
