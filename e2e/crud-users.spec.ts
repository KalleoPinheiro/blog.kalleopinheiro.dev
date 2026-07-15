import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

/** Part (b): full CRUD + validation exceptions for the auth `users` collection. */
test.describe("Dado o CRUD de users via API autenticada", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve rejeitar a criação sem senha com 400", async ({ page }) => {
    const response = await asJson(
      await page.request.post("/api/cms/users", {
        data: { email: "sem-senha@example.com", name: "Sem Senha" },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "password"),
    ).toBe(true);
  });

  test("Deve rejeitar senha curta com 400", async ({ page }) => {
    const response = await asJson(
      await page.request.post("/api/cms/users", {
        data: {
          email: "senha-curta@example.com",
          name: "Senha Curta",
          password: "1234",
        },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "password"),
    ).toBe(true);
  });

  test("Deve rejeitar e-mail duplicado com 400", async ({ page }) => {
    const first = await asJson(
      await page.request.post("/api/cms/users", {
        data: {
          email: "duplicado@example.com",
          name: "Primeiro",
          password: "senha12345",
        },
      }),
    );
    expect(first.status).toBe(201);

    const second = await asJson(
      await page.request.post("/api/cms/users", {
        data: {
          email: "duplicado@example.com",
          name: "Segundo",
          password: "outrasenha123",
        },
      }),
    );
    expect(second.status).toBe(400);
    expect(
      second.body.error?.issues?.some((issue) => issue.path === "email"),
    ).toBe(true);
  });

  test("Deve rejeitar um valor de role fora das opções permitidas", async ({
    page,
  }) => {
    const response = await asJson(
      await page.request.post("/api/cms/users", {
        data: {
          email: "role-invalido@example.com",
          name: "Role Inválido",
          password: "senha12345",
          role: "superuser",
        },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "role"),
    ).toBe(true);
  });

  test("Deve criar, atualizar e excluir um usuário", async ({ page }) => {
    const created = await asJson<{ id: string; role: string }>(
      await page.request.post("/api/cms/users", {
        data: {
          email: "editor@example.com",
          name: "Editor",
          password: "senha12345",
          role: "editor",
        },
      }),
    );
    expect(created.status).toBe(201);
    expect(created.body.data?.role).toBe("editor");
    const id = created.body.data?.id;

    const updated = await asJson<{ name: string }>(
      await page.request.patch(`/api/cms/users/${id}`, {
        data: { name: "Editor Renomeado" },
      }),
    );
    expect(updated.status).toBe(200);
    expect(updated.body.data?.name).toBe("Editor Renomeado");

    const deleted = await asJson(
      await page.request.delete(`/api/cms/users/${id}`),
    );
    expect(deleted.status).toBe(200);

    const afterDelete = await asJson(
      await page.request.get(`/api/cms/users/${id}`),
    );
    expect(afterDelete.status).toBe(404);
  });
});
