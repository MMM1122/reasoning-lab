import { test, expect } from "@playwright/test";

const ROUTES = ["/", "/agents", "/search", "/constraints", "/logic", "/planning", "/bayesian", "/decision", "/mdp", "/reinforcement", "/multi-agent", "/meta-reasoning", "/exam", "/notebook", "/knowledge-map", "/resources", "/meta-reasoning/study/summary"];

for (const route of ROUTES) {
  test(`${route} renders without page errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });
}
