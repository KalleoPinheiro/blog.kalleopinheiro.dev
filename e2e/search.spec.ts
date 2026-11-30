import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SITE = "https://blog.kalleopinheiro.com.br";

test.describe("Dado llms.txt e robots.txt", () => {
  test("Deve publicar o índice llms.txt só com o post publicado", async ({
    request,
  }) => {
    const text = await (await request.get("/llms.txt")).text();
    expect(text.startsWith("# blog.kalleopinheiro.com.br")).toBe(true);
    expect(text).toContain(`Base URL: ${SITE}/`);
    expect(text).toContain("/posts/rsc-mental-model");
    expect(text).toContain("fronteira");
    expect(text).not.toContain("rascunho-oculto");
  });

  test("Deve apontar describedby para o llms.txt", async ({ page }) => {
    await page.goto("/");
    const href = await page
      .locator('link[rel="describedby"]')
      .getAttribute("href");
    expect(href).toBe("/llms.txt");
  });

  test("Deve declarar Content Signals no robots.txt", async ({ request }) => {
    const text = await (await request.get("/robots.txt")).text();
    expect(text).toContain(
      "Content-Signal: search=yes, ai-input=yes, ai-train=no",
    );
    expect(text).toContain("Allow: /");
    expect(text).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(text).not.toContain("rascunho");
  });
});

test.describe("Dado a busca", () => {
  for (const viewport of [
    { width: 1440, height: 900, name: "desktop" },
    { width: 390, height: 844, name: "mobile" },
  ]) {
    test(`Deve buscar, destacar e esvaziar em ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await page.goto("/");
      await page.getByRole("button", { name: "Buscar posts" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();

      const results = await new AxeBuilder({ page })
        .include("[role=dialog]")
        .analyze();
      const blocking = results.violations.filter(
        (violation) =>
          violation.impact === "serious" || violation.impact === "critical",
      );
      expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);

      await dialog.getByLabel("Buscar posts").fill("serializacao");
      await expect(dialog.getByRole("link")).toContainText(
        "React Server Components",
      );

      await dialog.getByLabel("Buscar posts").fill("fronteira");
      await expect(dialog.locator("mark").first()).toBeVisible();

      await dialog.getByLabel("Buscar posts").fill("zzzzinexistente");
      await expect(dialog.getByText("Nenhum post encontrado.")).toBeVisible();

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 1,
      );
      expect(overflow).toBe(false);
    });
  }

  test("Deve abrir com a tecla barra e levar ao post", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("/");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Buscar posts").fill("rsc");
    await dialog.locator('a[href="/posts/rsc-mental-model"]').click();
    await expect(page).toHaveURL(/\/posts\/rsc-mental-model$/);
  });
});

const shotDir = process.env.SCREENSHOT_DIR;

test.describe("Dado os screenshots da busca", () => {
  test.skip(!shotDir, "SCREENSHOT_DIR não definido");

  test("Deve gravar a busca em desktop e mobile", async ({ page }) => {
    mkdirSync(shotDir as string, { recursive: true });
    for (const [name, viewport] of [
      ["search-desktop.png", { width: 1440, height: 900 }],
      ["search-mobile.png", { width: 390, height: 844 }],
    ] as const) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await page.getByRole("button", { name: "Buscar posts" }).click();
      await page
        .getByRole("dialog")
        .getByLabel("Buscar posts")
        .fill("fronteira");
      await expect(
        page.getByRole("dialog").locator("mark").first(),
      ).toBeVisible();
      await page.screenshot({
        path: `${shotDir}/${name}`,
        fullPage: false,
      });
    }
  });
});
