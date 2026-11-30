import { expect, test } from "@playwright/test";

/**
 * The public blog is static MDX. These checks guard the design-system chrome
 * and that the migrated post actually renders.
 */
test.describe("Dado o blog estático", () => {
  test("Deve carregar a home com o chrome do design system", async ({
    page,
  }) => {
    const response = await page.goto("/");

    expect(response?.status()).toBe(200);
    await expect(page.locator(".sv-header")).toBeVisible();
    await expect(page.locator(".sv-hero__title")).toBeVisible();
    await expect(page.locator(".sv-footer")).toBeVisible();
    await expect(
      page.getByText("Engenharia · IA · Sistemas — Uberlândia, BR"),
    ).toBeVisible();
    await expect(page.locator(".sv-featured-card")).toHaveCount(1);
  });

  test("Deve abrir o post em destaque sem recarregar a página", async ({
    page,
  }) => {
    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __noReload: boolean }).__noReload = true;
    });

    await page.locator(".sv-featured-card__title a").click();
    await page.waitForURL("**/posts/codigo-ia-gargalo-engenharia");

    await expect(page.locator(".sv-prose")).toBeVisible();
    await expect(page.locator("#sec-gargalo")).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { __noReload?: boolean }).__noReload,
      ),
    ).toBe(true);
  });

  test("Deve alternar o tema e manter a preferência ao recarregar", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: /alternar tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("Deve linkar GitHub e LinkedIn na página sobre", async ({ page }) => {
    await page.goto("/sobre");
    await expect(page.getByText(/escrevendo de Uberlândia, BR/)).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "GITHUB" })).toHaveAttribute(
      "href",
      "https://github.com/KalleoPinheiro",
    );
    await expect(main.getByRole("link", { name: "LINKEDIN" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/kalleopinheiro/",
    );
  });
});
