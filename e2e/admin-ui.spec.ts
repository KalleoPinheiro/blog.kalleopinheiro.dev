import { expect, test } from "@playwright/test";
import {
  asJson,
  fieldControl,
  loginAsBlogAdmin,
  resetDatabase,
} from "./helpers";

/** Part (f): the config-driven admin UI at /admin/cms. */
test.describe("Dado o admin UI do CMS", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve listar collections e globals no dashboard", async ({ page }) => {
    await page.goto("/admin/cms");
    await expect(page.getByRole("link", { name: /Categorias/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Páginas/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Usuários/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Mídias/ })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Configurações do site/ }),
    ).toBeVisible();
  });

  test("Deve criar uma categoria pelo formulário e listar na list view", async ({
    page,
  }) => {
    await page.goto("/admin/cms/collections/categories/new");
    await fieldControl(page, "name").fill("Categoria via UI");
    await fieldControl(page, "slug").fill("categoria-via-ui");
    await page.getByRole("button", { name: "Salvar e publicar" }).click();
    await page.waitForURL("**/admin/cms/collections/categories");
    await expect(
      page.getByRole("cell", { name: "Categoria via UI" }),
    ).toBeVisible();
  });

  test("Deve exibir o erro de validação ao salvar uma página sem título", async ({
    page,
  }) => {
    await page.goto("/admin/cms/collections/pages/new");
    await page.getByRole("button", { name: "Salvar e publicar" }).click();
    await expect(page.getByText("Validation failed")).toBeVisible();
    await expect(page.getByText(/Campo obrigatório/)).toBeVisible();
  });

  test("Deve editar e excluir uma categoria com confirmação", async ({
    page,
  }) => {
    const created = await asJson<{ id: string }>(
      await page.request.post("/api/cms/categories", {
        data: { name: "Editável", slug: "editavel" },
      }),
    );
    const id = created.body.data?.id;

    await page.goto(`/admin/cms/collections/categories/${id}`);
    await fieldControl(page, "name").fill("Editada via UI");
    await page.getByRole("button", { name: "Salvar e publicar" }).click();
    await page.waitForURL("**/admin/cms/collections/categories");
    await expect(
      page.getByRole("cell", { name: "Editada via UI" }),
    ).toBeVisible();

    await page.goto(`/admin/cms/collections/categories/${id}`);
    await page.getByRole("button", { name: "Excluir" }).click();
    await page.getByRole("button", { name: "Confirmar exclusão" }).click();
    await page.waitForURL("**/admin/cms/collections/categories");
    await expect(
      page.getByRole("cell", { name: "Editada via UI" }),
    ).toHaveCount(0);
  });

  test("Deve editar e salvar o global site-settings", async ({ page }) => {
    await page.goto("/admin/cms/globals/site-settings");
    await fieldControl(page, "siteTitle").fill("Blog do Kalleo (E2E)");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Salvo!")).toBeVisible();

    const saved = await asJson<{ siteTitle: string }>(
      await page.request.get("/api/cms/globals/site-settings"),
    );
    expect(saved.body.data?.siteTitle).toBe("Blog do Kalleo (E2E)");
  });

  test("Deve exibir o status de rascunho na list view", async ({ page }) => {
    const created = await asJson(
      await page.request.post("/api/cms/pages?draft=true", {
        data: { title: "Rascunho na lista" },
      }),
    );
    expect(created.status).toBe(201);

    await page.goto("/admin/cms/collections/pages");
    const row = page.locator("tr", { hasText: "Rascunho na lista" });
    await expect(row).toContainText("draft");
  });
});
