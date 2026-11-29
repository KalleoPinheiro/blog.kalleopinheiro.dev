import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const dir = process.env.SCREENSHOT_DIR;

test.describe("Dado os screenshots do blog", () => {
  test.skip(!dir, "SCREENSHOT_DIR não definido");

  test("Deve gravar home e post em desktop e mobile", async ({ page }) => {
    mkdirSync(dir as string, { recursive: true });
    const shots: Array<[string, { width: number; height: number }, string]> = [
      ["home-desktop.png", { width: 1440, height: 900 }, "/"],
      ["home-mobile.png", { width: 390, height: 844 }, "/"],
      [
        "post-desktop.png",
        { width: 1440, height: 900 },
        "/posts/rsc-mental-model",
      ],
      [
        "post-mobile.png",
        { width: 390, height: 844 },
        "/posts/rsc-mental-model",
      ],
    ];

    for (const [name, viewport, path] of shots) {
      await page.setViewportSize(viewport);
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await page.screenshot({
        path: `${dir}/${name}`,
        fullPage: true,
      });
    }
  });
});
