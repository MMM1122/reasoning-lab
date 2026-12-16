import { test, expect, type Page } from "@playwright/test";

const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), key);

test("search lab: playback runs to the end, steps back and resets", async ({ page }) => {
  await page.goto("/search");
  const counter = page.getByText(/^step \d+\/\d+$/).first();
  await expect(counter).toHaveText(/^step 0\/\d+$/);
  const total = Number((await counter.textContent())!.split("/")[1]);
  expect(total).toBeGreaterThan(1);

  await page.getByRole("button", { name: "Run to end" }).first().click();
  await expect(counter).toHaveText(`step ${total}/${total}`);
  await page.getByRole("button", { name: "Step backward" }).first().click();
  await expect(counter).toHaveText(`step ${total - 1}/${total}`);
  await page.getByRole("button", { name: "Reset" }).first().click();
  await expect(counter).toHaveText(`step 0/${total}`);

  // Play advances on its own.
  await page.getByRole("button", { name: "Play" }).first().click();
  await expect(counter).not.toHaveText(`step 0/${total}`);
});

test("saved experiment can be reopened from the notebook with the same configuration", async ({ page }) => {
  await page.goto("/search");
  const algo = page.getByLabel("Algorithm", { exact: true });
  await algo.selectOption("dfs");
  await page.getByRole("button", { name: /Save experiment/ }).first().click();

  const nb = await stored(page, "rl-notebook");
  expect(nb.state.entries.length).toBe(1);
  expect(nb.state.entries[0].module).toBe("search");

  await page.goto("/notebook");
  await page.getByRole("button", { name: /^dfs/ }).first().click();
  await page.getByRole("button", { name: /Reopen this experiment/ }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByLabel("Algorithm", { exact: true })).toHaveValue("dfs");

  // A fresh visit (no reopen) starts from the default configuration again.
  await page.reload();
  await expect(page.getByLabel("Algorithm", { exact: true })).not.toHaveValue("dfs");
});

test("language and theme toggles apply and persist across reloads", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle colour theme" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  await expect(page.locator("main h1").first()).toHaveText("智能如何从计算中涌现？");

  await page.reload();
  await expect(page.locator("main h1").first()).toHaveText("智能如何从计算中涌现？");
  await expect(page.locator("html")).toHaveClass(/light/);

  // English terminology stays visible in Chinese mode.
  await page.goto("/search");
  await expect(page.getByText(/Breadth-First Search|A\*/).first()).toBeVisible();
});

test("exam answers are recorded in learning progress", async ({ page }) => {
  await page.goto("/exam");
  const check = page.getByRole("button", { name: "Check answer" }).first();
  const card = check.locator("xpath=ancestor::div[contains(@class,'p-4')][1]");
  const numeric = card.getByLabel("Numeric answer");
  if (await numeric.count()) await numeric.fill("0");
  else await card.locator("div.mt-3 > button").first().click();
  await check.click();
  await expect(page.getByText(/this session: \d\/1/)).toBeVisible();

  const progress = await stored(page, "rl-progress");
  const records = Object.values(progress.state.questions) as { attempts: number }[];
  expect(records.length).toBe(1);
  expect(records[0].attempts).toBe(1);

  // Progress survives a reload (no hydration race).
  await page.reload();
  await page.waitForTimeout(300);
  const again = await stored(page, "rl-progress");
  expect(Object.keys(again.state.questions).length).toBe(1);
});

test("adaptive practice puts a confidently wrong answer first and explains why", async ({ page }) => {
  await page.goto("/exam");
  // Answer search-3 (numeric, answer 4) wrongly with high confidence.
  const card = page.locator("fieldset", { hasText: "What path cost does UCS return from S to G?" });
  await card.getByLabel("Numeric answer").fill("5");
  await card.getByRole("button", { name: "certain" }).click();
  await card.getByRole("button", { name: "Check answer" }).click();
  await page.getByRole("button", { name: /Adaptive/ }).click();
  const first = page.locator("fieldset").first();
  await expect(first).toContainText("What path cost does UCS return from S to G?");
  await expect(first).toContainText("answered wrong with high confidence");
});
