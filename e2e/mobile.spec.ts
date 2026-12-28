import { test, expect } from "@playwright/test";

for (const route of ["/", "/search", "/bayesian", "/mdp", "/constraints", "/meta-reasoning", "/exam", "/planning", "/notebook"]) {
  test(`${route} has no horizontal overflow on a phone`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("the study walkthrough fits a phone: its tables wrap instead of scrolling sideways, in English and Chinese", async ({ page }) => {
  for (const lang of ["en", "zh"]) {
    await page.addInitScript((l) => localStorage.setItem("rl-settings", JSON.stringify({ state: { lang: l }, version: 0 })), lang);
    await page.goto("/meta-reasoning/study");
    await expect(page.locator("[data-study-page]")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    // every decision table, the estimate's table and the wider-deferral table fit their own width; the h_FF split is narrow too
    const tables = page.locator("[data-study-decision] table, [data-aware-table], [data-select-defer-result] table, [data-size-byff] table, [data-sizes-compared] table, [data-next-tests] table, [data-ff-position] table, [data-select-lowtail-result] table, [data-bottom-share] table, [data-lowtail-split] table, [data-sizes-summary] table, [data-growth] table, [data-seed-ledger], [data-runs] table, [data-lowend-split] table, [data-windows] table, [data-study-toc], [data-window-intervals] table, [data-window-hetero] table, [data-planned-agree] table, [data-agree-power] table, [data-gap-bound-list], [data-pattern-bounds] table");
    const n = await tables.count();
    expect(n).toBeGreaterThanOrEqual(34);
    for (let i = 0; i < n; i++) {
      const [sw, cw] = await tables.nth(i).evaluate((el) => [el.scrollWidth, el.parentElement!.clientWidth]);
      expect(sw).toBeLessThanOrEqual(cw + 1);
    }
    // on a phone each test's verdict sits under its label, not in a sixth column
    await expect(page.locator("[data-study-verdict-phone]").first()).toBeVisible();
    const chart = await page.locator("[data-alpha-chart]").evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(chart[0]).toBeLessThanOrEqual(chart[1] + 1);
  }
});

test("mobile navigation menu opens and navigates", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("link", { name: /Markov Decision/ }).first().click();
  await expect(page).toHaveURL(/\/mdp$/);
});
