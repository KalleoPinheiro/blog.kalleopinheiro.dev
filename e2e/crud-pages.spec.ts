import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

/** Part (b): full CRUD + validation exceptions for `pages`. */
test.describe("Dado o CRUD de pages via API autenticada", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve rejeitar a criação sem o campo obrigatório title", async ({
    page,
  }) => {
    const response = await asJson(
      await page.request.post("/api/cms/pages", {
        data: { excerpt: "sem título" },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "title"),
    ).toBe(true);
  });

  test("Deve gerar o slug automaticamente a partir do title", async ({
    page,
  }) => {
    const response = await asJson<{ slug: string }>(
      await page.request.post("/api/cms/pages", {
        data: { title: "Minha Página De Teste" },
      }),
    );
    expect(response.status).toBe(201);
    expect(response.body.data?.slug).toBe("minha-pagina-de-teste");
  });

  test("Deve relacionar uma página a uma categoria e popular no read", async ({
    page,
  }) => {
    const category = await asJson<{ id: string }>(
      await page.request.post("/api/cms/categories", {
        data: { name: "Web", slug: "web" },
      }),
    );
    const categoryId = category.body.data?.id;

    const created = await asJson<{ id: string }>(
      await page.request.post("/api/cms/pages", {
        data: { title: "Página com categoria", category: categoryId },
      }),
    );
    expect(created.status).toBe(201);
    const id = created.body.data?.id;

    const fetched = await asJson<{
      category: { id: string; name: string } | string;
    }>(await page.request.get(`/api/cms/pages/${id}?depth=1`));
    expect(fetched.status).toBe(200);
    const populated = fetched.body.data?.category;
    expect(typeof populated).toBe("object");
    expect((populated as { id: string }).id).toBe(categoryId);
    expect((populated as { name: string }).name).toBe("Web");
  });

  test("Deve atualizar parcialmente sem alterar campos não enviados", async ({
    page,
  }) => {
    const created = await asJson<{ id: string; title: string }>(
      await page.request.post("/api/cms/pages", {
        data: { title: "Página original", excerpt: "resumo original" },
      }),
    );
    const id = created.body.data?.id;

    const updated = await asJson<{ title: string; excerpt: string }>(
      await page.request.patch(`/api/cms/pages/${id}`, {
        data: { excerpt: "resumo atualizado" },
      }),
    );
    expect(updated.status).toBe(200);
    expect(updated.body.data?.title).toBe("Página original");
    expect(updated.body.data?.excerpt).toBe("resumo atualizado");
  });

  test("Deve excluir uma página", async ({ page }) => {
    const created = await asJson<{ id: string }>(
      await page.request.post("/api/cms/pages", {
        data: { title: "Descartável" },
      }),
    );
    const id = created.body.data?.id;

    const deleted = await asJson(
      await page.request.delete(`/api/cms/pages/${id}`),
    );
    expect(deleted.status).toBe(200);

    const afterDelete = await asJson(
      await page.request.get(`/api/cms/pages/${id}`),
    );
    expect(afterDelete.status).toBe(404);
  });
});
