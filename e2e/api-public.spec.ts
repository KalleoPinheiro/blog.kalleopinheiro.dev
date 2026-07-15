import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

/**
 * Part (a): anonymous access to the public CMS REST API and its exception
 * paths (auth boundary, unknown routes, malformed input). See docs/cms.md
 * "Erros seguem o envelope compartilhado".
 */
test.describe("Dado a API pública do CMS", () => {
  test.beforeEach(async () => {
    await resetDatabase();
  });

  test("Deve listar apenas páginas publicadas para um visitante anônimo", async ({
    page,
    request,
  }) => {
    await loginAsBlogAdmin(page);
    const published = await page.request.post("/api/cms/pages", {
      data: { title: "Página pública" },
    });
    expect(published.status()).toBe(201);
    const draft = await page.request.post("/api/cms/pages?draft=true", {
      data: { title: "Página rascunho" },
    });
    expect(draft.status()).toBe(201);

    const anonymous = await asJson<{
      docs: ReadonlyArray<{ title: string; _status: string }>;
    }>(await request.get("/api/cms/pages"));
    expect(anonymous.status).toBe(200);
    const titles = (anonymous.body.data?.docs ?? []).map((doc) => doc.title);
    expect(titles).toContain("Página pública");
    expect(titles).not.toContain("Página rascunho");
  });

  test("Deve ler o global site-settings sem autenticação", async ({
    request,
  }) => {
    const response = await asJson(
      await request.get("/api/cms/globals/site-settings"),
    );
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  test("Deve retornar 401 quando anônimo tenta criar uma página", async ({
    request,
  }) => {
    const response = await asJson(
      await request.post("/api/cms/pages", { data: { title: "Intrusa" } }),
    );
    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  test("Deve retornar 404 para uma collection inexistente", async ({
    request,
  }) => {
    const response = await asJson(await request.get("/api/cms/nao-existe"));
    expect(response.status).toBe(404);
  });

  test("Deve retornar 404 para um id inexistente", async ({ request }) => {
    const response = await asJson(
      await request.get("/api/cms/pages/00000000-0000-4000-8000-000000000000"),
    );
    expect(response.status).toBe(404);
  });

  test("Deve retornar 400 quando o parâmetro where é JSON inválido", async ({
    request,
  }) => {
    const response = await asJson(
      await request.get("/api/cms/pages?where=%7Bnot-json"),
    );
    expect(response.status).toBe(400);
  });

  test("Deve retornar 400 quando o parâmetro where não é um objeto", async ({
    request,
  }) => {
    const response = await asJson(
      await request.get(`/api/cms/pages?where=${encodeURIComponent("[1,2]")}`),
    );
    expect(response.status).toBe(400);
  });

  test("Deve retornar 405 para um método não suportado na raiz da collection", async ({
    request,
  }) => {
    const response = await asJson(await request.delete("/api/cms/pages"));
    expect(response.status).toBe(405);
  });

  test("Deve retornar 400 para um corpo JSON malformado", async ({
    request,
  }) => {
    const response = await asJson(
      await request.post("/api/cms/categories", {
        headers: { "content-type": "application/json" },
        data: '{"slug": "quebrado"',
      }),
    );
    expect(response.status).toBe(400);
  });
});
