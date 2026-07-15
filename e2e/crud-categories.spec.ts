import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

/** Part (b): full CRUD + validation/uniqueness exceptions for `categories`. */
test.describe("Dado o CRUD de categories via API autenticada", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve rejeitar slug com caracteres inválidos com 400 e issues", async ({
    page,
  }) => {
    const response = await asJson(
      await page.request.post("/api/cms/categories", {
        data: { name: "Engenharia", slug: "Não Válido!" },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "slug"),
    ).toBe(true);
  });

  test("Deve criar, atualizar e excluir uma categoria", async ({ page }) => {
    const created = await asJson<{ id: string; name: string; slug: string }>(
      await page.request.post("/api/cms/categories", {
        data: { name: "Engenharia", slug: "engenharia" },
      }),
    );
    expect(created.status).toBe(201);
    const id = created.body.data?.id;
    expect(id).toBeTruthy();

    const updated = await asJson<{ name: string }>(
      await page.request.patch(`/api/cms/categories/${id}`, {
        data: { name: "Engenharia de Software" },
      }),
    );
    expect(updated.status).toBe(200);
    expect(updated.body.data?.name).toBe("Engenharia de Software");

    const deleted = await asJson(
      await page.request.delete(`/api/cms/categories/${id}`),
    );
    expect(deleted.status).toBe(200);

    const afterDelete = await asJson(
      await page.request.get(`/api/cms/categories/${id}`),
    );
    expect(afterDelete.status).toBe(404);
  });

  test("Deve rejeitar slug duplicado com 400 (unicidade)", async ({ page }) => {
    const first = await asJson(
      await page.request.post("/api/cms/categories", {
        data: { name: "IA", slug: "ia" },
      }),
    );
    expect(first.status).toBe(201);

    const duplicate = await asJson(
      await page.request.post("/api/cms/categories", {
        data: { name: "Inteligência Artificial", slug: "ia" },
      }),
    );
    expect(duplicate.status).toBe(400);
    expect(
      duplicate.body.error?.issues?.some((issue) => issue.path === "slug"),
    ).toBe(true);
  });
});
