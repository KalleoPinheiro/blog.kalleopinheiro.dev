import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/posts/rsc-mental-model", "/tags", "/posts/nao-existe"];

test.describe("Dado a acessibilidade das páginas públicas", () => {
  for (const path of PAGES) {
    test(`Deve não ter violação crítica ou séria do axe em ${path}`, async ({
      page,
    }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter(
        (violation) =>
          violation.impact === "serious" || violation.impact === "critical",
      );
      expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
    });
  }
});

test.describe("Dado a responsividade", () => {
  for (const viewport of [
    { width: 390, height: 844, name: "mobile" },
    { width: 768, height: 1024, name: "tablet" },
    { width: 1440, height: 900, name: "desktop" },
  ]) {
    for (const path of ["/", "/posts/rsc-mental-model", "/tags", "/sobre"]) {
      test(`Deve não estourar a largura em ${viewport.name} ${path}`, async ({
        page,
      }) => {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await page.goto(path);
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth + 1,
        );
        expect(overflow).toBe(false);
      });
    }
  }
});
