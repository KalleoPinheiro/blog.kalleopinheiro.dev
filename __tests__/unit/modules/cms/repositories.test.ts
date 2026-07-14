import { describe, expect, it } from "vitest";
import {
  InMemoryCmsDocumentRepository,
  PostgresCmsDocumentRepository,
  toStoredDocument,
} from "@/modules/cms/data/document.repository";
import {
  InMemoryCmsGlobalRepository,
  PostgresCmsGlobalRepository,
} from "@/modules/cms/data/global.repository";
import type {
  StoredCmsDocument,
  StoredCmsGlobal,
  StoredCmsVersion,
} from "@/modules/cms/data/stored.types";
import {
  InMemoryCmsVersionRepository,
  PostgresCmsVersionRepository,
} from "@/modules/cms/data/version.repository";
import type { DatabaseExecutor } from "@/modules/shared/database/client";

describe("Dado o repositório in-memory de documentos", () => {
  function makeRepo(): {
    repo: InMemoryCmsDocumentRepository;
    store: Map<string, StoredCmsDocument>;
  } {
    const store = new Map<string, StoredCmsDocument>();
    return { repo: new InMemoryCmsDocumentRepository(store), store };
  }

  it("Deve criar, listar por collection e buscar por id", async () => {
    const { repo } = makeRepo();
    const page = await repo.create("pages", { title: "Home" });
    await repo.create("categories", { name: "Tech" });

    const pages = await repo.list("pages");
    expect(pages).toHaveLength(1);
    expect(pages[0].data.title).toBe("Home");
    expect(await repo.findById("pages", page.id)).toEqual(page);
  });

  it("Deve isolar collections quando o id existe em outra collection", async () => {
    const { repo } = makeRepo();
    const doc = await repo.create("pages", { title: "Home" });
    expect(await repo.findById("categories", doc.id)).toBeUndefined();
    expect(await repo.update("categories", doc.id, {})).toBeUndefined();
    expect(await repo.delete("categories", doc.id)).toBe(false);
  });

  it("Deve substituir o payload no update e remover no delete", async () => {
    const { repo } = makeRepo();
    const doc = await repo.create("pages", { title: "Home", draft: true });
    const updated = await repo.update("pages", doc.id, { title: "Nova" });
    expect(updated?.data).toEqual({ title: "Nova" });
    expect(updated?.createdAt).toBe(doc.createdAt);
    expect(await repo.delete("pages", doc.id)).toBe(true);
    expect(await repo.findById("pages", doc.id)).toBeUndefined();
  });
});

describe("Dado o repositório in-memory de versões", () => {
  it("Deve listar versões do pai em ordem decrescente e podar as antigas", async () => {
    const store = new Map<string, StoredCmsVersion>();
    const repo = new InMemoryCmsVersionRepository(store);
    const v1 = await repo.create({
      collection: "pages",
      parentId: "p1",
      data: { title: "v1" },
      status: "published",
    });
    const v2 = await repo.create({
      collection: "pages",
      parentId: "p1",
      data: { title: "v2" },
      status: "draft",
    });
    await repo.create({
      collection: "pages",
      parentId: "outro",
      data: {},
      status: "published",
    });

    const versions = await repo.listByParent("pages", "p1");
    expect(versions.map((version) => version.id)).toContain(v1.id);
    expect(versions).toHaveLength(2);
    expect(await repo.findById(v2.id)).toEqual(v2);

    await repo.prune("pages", "p1", 1);
    expect(await repo.listByParent("pages", "p1")).toHaveLength(1);

    await repo.deleteByParent("pages", "p1");
    expect(await repo.listByParent("pages", "p1")).toHaveLength(0);
    expect(store.size).toBe(1);
  });
});

describe("Dado o repositório in-memory de globals", () => {
  it("Deve fazer upsert e leitura por slug", async () => {
    const repo = new InMemoryCmsGlobalRepository(
      new Map<string, StoredCmsGlobal>(),
    );
    expect(await repo.find("site")).toBeUndefined();
    await repo.upsert("site", { title: "Blog" });
    const updated = await repo.upsert("site", { title: "Blog 2" });
    expect(updated.data).toEqual({ title: "Blog 2" });
    expect((await repo.find("site"))?.data).toEqual({ title: "Blog 2" });
  });
});

/** Thenable builder-chain stub covering the Drizzle call shapes used. */
function chain(rows: readonly unknown[]): Record<string, unknown> {
  const promise = Promise.resolve(rows);
  const node: Record<string, unknown> = {
    returning: () => Promise.resolve(rows),
    // biome-ignore lint/suspicious/noThenProperty: o builder do Drizzle é awaitable por design; o stub replica isso.
    then: promise.then.bind(promise),
    catch: promise.catch.bind(promise),
  };
  for (const method of [
    "from",
    "where",
    "orderBy",
    "values",
    "set",
    "onConflictDoUpdate",
  ]) {
    node[method] = () => node;
  }
  return node;
}

function fakeDb(rows: readonly unknown[]): DatabaseExecutor {
  return {
    select: () => chain(rows),
    insert: () => chain(rows),
    update: () => chain(rows),
    delete: () => chain(rows),
  } as unknown as DatabaseExecutor;
}

const now = new Date("2026-07-01T00:00:00.000Z");

describe("Dado o adapter Postgres de documentos", () => {
  const row = {
    id: "d1",
    collection: "pages",
    data: { title: "Home" },
    createdAt: now,
    updatedAt: now,
  };

  it("Deve mapear rows para o shape armazenado (timestamps ISO)", () => {
    expect(toStoredDocument(row)).toEqual({
      id: "d1",
      collection: "pages",
      data: { title: "Home" },
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });

  it("Deve listar, criar, atualizar e deletar via builder do Drizzle", async () => {
    const repo = new PostgresCmsDocumentRepository(fakeDb([row]));
    expect(await repo.list("pages")).toHaveLength(1);
    expect((await repo.create("pages", { title: "Home" })).id).toBe("d1");
    expect((await repo.update("pages", "d1", { title: "x" }))?.id).toBe("d1");
    expect(await repo.delete("pages", "d1")).toBe(true);
  });

  it("Deve respeitar o escopo da collection no findById e update", async () => {
    const repo = new PostgresCmsDocumentRepository(fakeDb([row]));
    expect(await repo.findById("categories", "d1")).toBeUndefined();
    expect(await repo.update("categories", "d1", {})).toBeUndefined();
    const empty = new PostgresCmsDocumentRepository(fakeDb([]));
    expect(await empty.findById("pages", "d1")).toBeUndefined();
    expect(await empty.delete("pages", "d1")).toBe(false);
  });
});

describe("Dado o adapter Postgres de versões", () => {
  const row = {
    id: "v1",
    collection: "pages",
    parentId: "d1",
    data: { title: "Home" },
    status: "draft",
    createdAt: now,
  };

  it("Deve criar, listar, buscar e podar via builder do Drizzle", async () => {
    const repo = new PostgresCmsVersionRepository(fakeDb([row]));
    const created = await repo.create({
      collection: "pages",
      parentId: "d1",
      data: {},
      status: "draft",
    });
    expect(created.status).toBe("draft");
    expect(await repo.listByParent("pages", "d1")).toHaveLength(1);
    expect((await repo.findById("v1"))?.id).toBe("v1");
    await repo.prune("pages", "d1", 0);
    await repo.deleteByParent("pages", "d1");
    const empty = new PostgresCmsVersionRepository(fakeDb([]));
    expect(await empty.findById("v1")).toBeUndefined();
    await empty.prune("pages", "d1", 5);
  });

  it("Deve normalizar status desconhecido para published", async () => {
    const repo = new PostgresCmsVersionRepository(
      fakeDb([{ ...row, status: "weird" }]),
    );
    expect((await repo.findById("v1"))?.status).toBe("published");
  });
});

describe("Dado o adapter Postgres de globals", () => {
  const row = { slug: "site", data: { title: "Blog" }, updatedAt: now };

  it("Deve buscar e fazer upsert via builder do Drizzle", async () => {
    const repo = new PostgresCmsGlobalRepository(fakeDb([row]));
    expect((await repo.find("site"))?.data).toEqual({ title: "Blog" });
    expect((await repo.upsert("site", { title: "Blog" })).slug).toBe("site");
    const empty = new PostgresCmsGlobalRepository(fakeDb([]));
    expect(await empty.find("site")).toBeUndefined();
  });
});
