import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

// A minimal valid 1x1 transparent PNG, used as the "ok" upload fixture.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

/** Part (b): full CRUD + validation exceptions for the upload `media` collection. */
test.describe("Dado o CRUD de media via API autenticada", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve fazer upload multipart com sucesso", async ({ page }) => {
    const response = await asJson<{
      id: string;
      url: string;
      mimeType: string;
    }>(
      await page.request.post("/api/cms/media", {
        multipart: {
          _payload: JSON.stringify({ alt: "Foto de teste" }),
          file: {
            name: "photo.png",
            mimeType: "image/png",
            buffer: Buffer.from(PNG_BASE64, "base64"),
          },
        },
      }),
    );
    expect(response.status).toBe(201);
    expect(response.body.data?.mimeType).toBe("image/png");
    expect(response.body.data?.url).toBeTruthy();
  });

  test("Deve rejeitar um tipo MIME não permitido com 400", async ({ page }) => {
    const response = await asJson(
      await page.request.post("/api/cms/media", {
        multipart: {
          _payload: JSON.stringify({}),
          file: {
            name: "notes.txt",
            mimeType: "text/plain",
            buffer: Buffer.from("hello"),
          },
        },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "file"),
    ).toBe(true);
  });

  test("Deve rejeitar a criação sem arquivo com 400", async ({ page }) => {
    const response = await asJson(
      await page.request.post("/api/cms/media", {
        data: { alt: "Sem arquivo" },
      }),
    );
    expect(response.status).toBe(400);
    expect(
      response.body.error?.issues?.some((issue) => issue.path === "file"),
    ).toBe(true);
  });

  test("Deve excluir a mídia e remover o documento", async ({ page }) => {
    const created = await asJson<{ id: string }>(
      await page.request.post("/api/cms/media", {
        multipart: {
          _payload: JSON.stringify({}),
          file: {
            name: "delete-me.png",
            mimeType: "image/png",
            buffer: Buffer.from(PNG_BASE64, "base64"),
          },
        },
      }),
    );
    expect(created.status).toBe(201);
    const id = created.body.data?.id;

    const deleted = await asJson(
      await page.request.delete(`/api/cms/media/${id}`),
    );
    expect(deleted.status).toBe(200);

    const afterDelete = await asJson(
      await page.request.get(`/api/cms/media/${id}`),
    );
    expect(afterDelete.status).toBe(404);
  });
});
