import { expect, test } from "@playwright/test";
import { resetDatabase } from "./helpers";

/** Part (g): sanity that the classic blog (pre-CMS) still works. */
test.describe("Dado o blog clássico", () => {
  test.beforeEach(async () => {
    await resetDatabase();
  });

  test("Deve carregar a home com sucesso", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
  });

  test("Deve responder ok no healthcheck", async ({ request }) => {
    const response = await request.get("/api/healthcheck");
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { status: string };
    expect(body.status).toBe("ok");
  });
});
