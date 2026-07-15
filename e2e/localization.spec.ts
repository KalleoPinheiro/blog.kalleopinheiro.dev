import { expect, test } from "@playwright/test";
import { asJson, loginAsBlogAdmin, resetDatabase } from "./helpers";

interface CategoryDoc {
  readonly id: string;
  readonly name: unknown;
}

/**
 * Part (d): localization (`localization: { locales: ["pt", "en"], defaultLocale:
 * "pt" }` in cms.config.ts) via the `categories.name` localized field.
 */
test.describe("Dado um documento com campos localizados", () => {
  test.beforeEach(async ({ page }) => {
    await resetDatabase();
    await loginAsBlogAdmin(page);
  });

  test("Deve gravar pt e en e ler por locale com fallback e locale=all", async ({
    page,
  }) => {
    const created = await asJson<CategoryDoc>(
      await page.request.post("/api/cms/categories?locale=pt", {
        data: { name: "Categoria PT", slug: "loc-cat" },
      }),
    );
    expect(created.status).toBe(201);
    const id = created.body.data?.id;

    const updated = await asJson<CategoryDoc>(
      await page.request.patch(`/api/cms/categories/${id}?locale=en`, {
        data: { name: "Category EN" },
      }),
    );
    expect(updated.status).toBe(200);
    expect(updated.body.data?.name).toBe("Category EN");

    const readPt = await asJson<CategoryDoc>(
      await page.request.get(`/api/cms/categories/${id}?locale=pt`),
    );
    expect(readPt.body.data?.name).toBe("Categoria PT");

    const readEn = await asJson<CategoryDoc>(
      await page.request.get(`/api/cms/categories/${id}?locale=en`),
    );
    expect(readEn.body.data?.name).toBe("Category EN");

    // A locale outside cms.config.ts's `locales` falls back to the default
    // locale (pt) rather than erroring — see domain/locale.ts `resolveLocale`.
    const readUnsupported = await asJson<CategoryDoc>(
      await page.request.get(`/api/cms/categories/${id}?locale=fr`),
    );
    expect(readUnsupported.status).toBe(200);
    expect(readUnsupported.body.data?.name).toBe("Categoria PT");

    const readAll = await asJson<CategoryDoc>(
      await page.request.get(`/api/cms/categories/${id}?locale=all`),
    );
    expect(readAll.status).toBe(200);
    expect(readAll.body.data?.name).toEqual({
      pt: "Categoria PT",
      en: "Category EN",
    });
  });

  test("Deve cair no fallback do locale padrão quando a tradução não existe", async ({
    page,
  }) => {
    const created = await asJson<CategoryDoc>(
      await page.request.post("/api/cms/categories?locale=pt", {
        data: { name: "Somente PT", slug: "loc-fallback" },
      }),
    );
    const id = created.body.data?.id;

    const readEn = await asJson<CategoryDoc>(
      await page.request.get(`/api/cms/categories/${id}?locale=en`),
    );
    expect(readEn.status).toBe(200);
    expect(readEn.body.data?.name).toBe("Somente PT");
  });
});
