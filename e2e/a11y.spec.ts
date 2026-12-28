import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const ROUTES = ["/", "/agents", "/search", "/constraints", "/logic", "/planning", "/bayesian", "/decision", "/mdp", "/reinforcement", "/multi-agent", "/meta-reasoning", "/exam", "/notebook", "/knowledge-map", "/resources", "/meta-reasoning/study/summary"];

for (const theme of ["dark", "light"] as const) {
  for (const route of ROUTES) {
    test(`${route} has no WCAG 2 A/AA violations (${theme} theme)`, async ({ page }) => {
      await page.addInitScript((th) => localStorage.setItem("rl-settings", JSON.stringify({ state: { lang: "en", theme: th }, version: 0 })), theme);
      await page.goto(route);
      await expect(page.locator("main h1").first()).toBeVisible();
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    });
  }
}
