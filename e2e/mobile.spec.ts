import { test, expect } from "@playwright/test";

for (const route of ["/", "/search", "/bayesian", "/mdp", "/constraints", "/meta-reasoning", "/exam", "/planning", "/notebook"]) {
  test(`${route} has no horizontal overflow on a phone`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("mobile navigation menu opens and navigates", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("link", { name: /Markov Decision/ }).first().click();
  await expect(page).toHaveURL(/\/mdp$/);
});
