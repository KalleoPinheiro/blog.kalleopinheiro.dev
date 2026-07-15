import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

interface PageDoc {
  readonly id: string;
  readonly excerpt?: string;
  readonly _status?: string;
}

interface VersionDoc {
  readonly id: string;
  readonly status: string;
  // Version snapshots persist the raw stored shape, so localized fields
  // (like pages.excerpt) are per-locale maps — see domain/locale.ts.
  readonly data: { readonly excerpt?: string | { readonly pt?: string } };
}

/** Normalizes a snapshot's localized excerpt to its pt value. */
function excerptOf(version: VersionDoc): string | undefined {
  const { excerpt } = version.data;
  return typeof excerpt === "string" ? excerpt : excerpt?.pt;
}

/** Part (c): drafts and version history/restore for the `pages` collection. */
test.describe("Dado o fluxo de rascunhos e versões de pages", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve criar um rascunho invisível para leitura anônima", async ({
    page,
    request,
  }) => {
    const response = await asJson<PageDoc>(
      await page.request.post("/api/cms/pages?draft=true", {
        data: { title: "Só rascunho", excerpt: "v1" },
      }),
    );
    expect(response.status).toBe(201);
    expect(response.body.data?._status).toBe("draft");
    const id = response.body.data?.id;

    // The row exists but its `_status` doesn't match the anonymous row-level
    // access Where (`_status: published`), which the CMS surfaces as
    // "forbidden" rather than "not found" — see cms.config.ts `pages.access.read`.
    const anonymous = await asJson(await request.get(`/api/cms/pages/${id}`));
    expect(anonymous.status).toBe(401);
  });

  test("Deve manter o publicado intacto ao salvar um rascunho por cima e o rascunho legível com draft=true", async ({
    page,
    request,
  }) => {
    const created = await asJson<PageDoc>(
      await page.request.post("/api/cms/pages", {
        data: { title: "Página versionada", excerpt: "v1" },
      }),
    );
    const id = created.body.data?.id;
    expect(created.body.data?._status).toBe("published");

    const draftUpdate = await asJson<PageDoc>(
      await page.request.patch(`/api/cms/pages/${id}?draft=true`, {
        data: { excerpt: "v2-rascunho" },
      }),
    );
    expect(draftUpdate.status).toBe(200);
    expect(draftUpdate.body.data?._status).toBe("draft");

    const publishedRead = await asJson<PageDoc>(
      await request.get(`/api/cms/pages/${id}`),
    );
    expect(publishedRead.status).toBe(200);
    expect(publishedRead.body.data?.excerpt).toBe("v1");

    const draftRead = await asJson<PageDoc>(
      await page.request.get(`/api/cms/pages/${id}?draft=true`),
    );
    expect(draftRead.status).toBe(200);
    expect(draftRead.body.data?.excerpt).toBe("v2-rascunho");
  });

  test("Deve publicar o rascunho e listar/restaurar o histórico de versões", async ({
    page,
    request,
  }) => {
    const created = await asJson<PageDoc>(
      await page.request.post("/api/cms/pages", {
        data: { title: "Página com histórico", excerpt: "v1" },
      }),
    );
    const id = created.body.data?.id;

    await page.request.patch(`/api/cms/pages/${id}?draft=true`, {
      data: { excerpt: "v2-rascunho" },
    });

    const published = await asJson<PageDoc>(
      await page.request.patch(`/api/cms/pages/${id}`, {
        data: { excerpt: "v3-publicada" },
      }),
    );
    expect(published.status).toBe(200);
    expect(published.body.data?.excerpt).toBe("v3-publicada");
    expect(published.body.data?._status).toBe("published");

    const publicRead = await asJson<PageDoc>(
      await request.get(`/api/cms/pages/${id}`),
    );
    expect(publicRead.body.data?.excerpt).toBe("v3-publicada");

    const history = await asJson<readonly VersionDoc[]>(
      await page.request.get(`/api/cms/pages/${id}/versions`),
    );
    expect(history.status).toBe(200);
    const versions = history.body.data ?? [];
    expect(versions.length).toBeGreaterThanOrEqual(3);
    const excerpts = versions.map(excerptOf);
    expect(excerpts).toContain("v1");
    expect(excerpts).toContain("v2-rascunho");
    expect(excerpts).toContain("v3-publicada");

    const originalVersion = versions.find(
      (version) => excerptOf(version) === "v1",
    );
    expect(originalVersion).toBeDefined();

    const restored = await asJson<PageDoc>(
      await page.request.post(`/api/cms/pages/versions/${originalVersion?.id}`),
    );
    expect(restored.status).toBe(200);
    expect(restored.body.data?.excerpt).toBe("v1");

    const afterRestore = await asJson<PageDoc>(
      await request.get(`/api/cms/pages/${id}`),
    );
    expect(afterRestore.body.data?.excerpt).toBe("v1");
  });
});
