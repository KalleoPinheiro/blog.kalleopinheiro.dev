import { expect, test } from "@playwright/test";
import { resetDatabase } from "./helpers";

/**
 * Part (g): sanity that the classic blog (pre-CMS) still works.
 *
 * Since the public blog renders through `@still-void/ui`, these also guard the
 * migration: a broken design-system import, a missing stylesheet or a wrapper
 * that lost `next/link` all surface here. Assertions target the `sv-*` contract
 * and real user-visible behaviour, not markup details.
 */
test.describe("Dado o blog clássico", () => {
  test.beforeEach(async () => {
    await resetDatabase();
  });

  test("Deve responder ok no healthcheck", async ({ request }) => {
    const response = await request.get("/api/healthcheck");
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { status: string };
    expect(body.status).toBe("ok");
  });

  test("Deve carregar a home com o chrome do design system", async ({
    page,
  }) => {
    // Arrange & Act
    const response = await page.goto("/");

    // Assert
    expect(response?.status()).toBe(200);
    await expect(page.locator(".sv-header")).toBeVisible();
    await expect(page.locator(".sv-hero__title")).toBeVisible();
    await expect(page.locator(".sv-footer")).toBeVisible();
  });

  test("Deve listar os posts em cards do design system", async ({ page }) => {
    // Act
    await page.goto("/");

    // Assert
    await expect(page.locator(".sv-featured-card")).toHaveCount(1);
    await expect(page.locator(".sv-post-card")).not.toHaveCount(0);
  });

  test("Deve navegar para o post sem recarregar a página", async ({ page }) => {
    // Arrange — os componentes de link da lib emitem <a> puro; o blog usa as
    // recipes com next/link justamente para não perder a navegação client-side.
    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __noReload: boolean }).__noReload = true;
    });

    // Act
    await page.locator(".sv-post-card__title a").first().click();
    await page.waitForURL("**/posts/**");

    // Assert — a flag sobrevive porque o documento não foi recarregado.
    await expect(page.locator(".sv-prose")).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { __noReload?: boolean }).__noReload,
      ),
    ).toBe(true);
  });

  test("Deve alternar o tema e manter a preferência ao recarregar", async ({
    page,
  }) => {
    // Arrange
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Act
    await page.getByRole("button", { name: "Alternar tema" }).click();

    // Assert
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // Act — o <ThemeScript> roda antes da pintura e reaplica a preferência.
    await page.reload();

    // Assert
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});
