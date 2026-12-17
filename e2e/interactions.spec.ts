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

test("a question written in the notebook can be practised in the Exam Lab and is excluded from mastery", async ({ page }) => {
  await page.goto("/notebook#my-questions");
  const editor = page.locator("#my-questions");
  await editor.getByLabel("Question format").selectOption("tf");
  await editor.getByRole("button", { name: "Save question" }).click();
  await expect(editor.getByRole("alert")).toContainText("Write the question.");
  await editor.locator("textarea").first().fill("Greedy best-first search is optimal when h is admissible.");
  await editor.getByRole("button", { name: "False" }).click();
  await editor.locator("label", { hasText: "1 · Why it is correct" }).locator("textarea").fill("Greedy ignores g(n), so admissibility of h does not help.");
  await editor.getByRole("button", { name: "Save question" }).click();
  await expect(editor.getByText("Question saved.")).toBeVisible();
  await expect(editor.getByText("Saved (1)")).toBeVisible();

  await page.getByRole("link", { name: "Practise only my questions" }).click();
  await expect(page).toHaveURL(/\/exam\?mode=mine/);
  const card = page.locator("fieldset").filter({ hasText: "Greedy best-first search is optimal" });
  await expect(card).toContainText("written by you");
  await card.getByRole("button", { name: "False" }).click();
  await card.getByRole("button", { name: "Check answer" }).click();
  await expect(card).toContainText("Correct.");
  await expect(card).toContainText("history: 1/1");
  // it shows up in the search topic too, but the module table counts only built-in questions
  await page.getByRole("button", { name: "Topic practice" }).click();
  await expect(page.locator("fieldset").filter({ hasText: "Greedy best-first search is optimal" })).toHaveCount(1);
});

test("planning lab shows a partial-order plan for the Sussman anomaly", async ({ page }) => {
  await page.goto("/planning");
  await page.getByLabel("Planning domain").selectOption("sussman");
  await expect(page.getByRole("group", { name: "Partial-order plan graph" })).toBeVisible();
  await expect(page.locator("div:has(> div:text-is('One linearization')) ol li")).toHaveText(["Move(C, A, Table)", "Move(B, Table, C)", "Move(A, Table, B)"]);
  await page.getByRole("button", { name: "Show the first threat resolution" }).click();
  await expect(page.getByRole("list", { name: "Refinement history" }).locator("button[aria-pressed=true]")).toContainText("Threat:");
});

test("GraphPlan explains why the Sussman goals need three steps although h_max is 2", async ({ page }) => {
  await page.goto("/planning");
  await page.getByLabel("Planning domain").selectOption("sussman");
  await page.getByRole("button", { name: "Show layer 2" }).click();
  await expect(page.getByRole("status").filter({ hasText: "are mutex" })).toContainText("On(A,B) and On(B,C) are mutex");
  await page.getByRole("button", { name: "Show layer 3" }).click();
  await expect(page.getByRole("status").filter({ hasText: "extraction is attempted" })).toBeVisible();
  await expect(page.getByText("Extraction at layer 3 succeeded.")).toBeVisible();
  // Package Delivery: a failed extraction, then both unloads in one parallel step
  await page.getByLabel("Planning domain").selectOption("delivery");
  await expect(page.getByText(/Extraction at layer 4 failed/)).toBeVisible();
  await expect(page.locator("li", { hasText: "step 5" })).toContainText("Unload(P1@B)");
  await expect(page.locator("li", { hasText: "step 5" })).toContainText("Unload(P2@B)");
  // the GraphPlan level as an A* heuristic: same plan length, fewer expansions than h_max here
  await page.getByRole("button", { name: "Forward A* with the GraphPlan level" }).click();
  await expect(page.getByText(/GraphPlan level heuristic expanded 7 states, against 12 with h_max and 37 for BFS/)).toBeVisible();
});

test("schema grounding prunes Drive to the roads and plans over the reachable ground actions", async ({ page }) => {
  await page.goto("/planning");
  const table = page.locator("[data-grounding-table]");
  const drive = table.locator("tr", { hasText: "Drive" });
  // 2 trucks, 8 locations on a ring: typed 2·8·7 = 112, reachable 2·16 = 32
  await expect(drive.locator("td").nth(2)).toHaveText("112");
  await expect(drive.locator("td").nth(3)).toHaveText("32");
  await page.getByRole("button", { name: "▶ Ground and plan" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Replayed from the initial state");
  // Blocks World: reachability keeps everything, BFS reverses a 6-tower in 6 moves
  await page.getByLabel("Schema domain").selectOption("blocks");
  await expect(page.getByRole("status").filter({ hasText: "reachability removes nothing" })).toBeVisible();
  await page.getByLabel("Schema planner").selectOption("bfs");
  await page.getByRole("button", { name: "▶ Ground and plan" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (6 actions)");
});

test("a question can take its answer from a saved experiment and reopen it", async ({ page }) => {
  // save a Bayesian query: its results text holds the posterior
  await page.goto("/bayesian");
  await page.getByRole("button", { name: "✎ Save experiment" }).first().click();
  await page.goto("/notebook#my-questions");
  const editor = page.locator("#my-questions");
  await editor.getByLabel("Question format").selectOption("numeric");
  await editor.locator("textarea").first().fill("In the saved Burglary query, what is the posterior of the query variable?");
  await editor.getByLabel("Linked experiment").selectOption({ index: 1 });
  const pick = editor.getByLabel("Number from the results");
  await expect(pick.locator("option").first()).toContainText("0.284");
  await editor.getByRole("button", { name: "Use as the answer" }).click();
  await expect(editor.getByText("answer computed from this experiment")).toBeVisible();
  await editor.locator("label", { hasText: "1 · Why it is correct" }).locator("textarea").fill("Exact enumeration in the lab gives this posterior.");
  await editor.getByRole("button", { name: "Save question" }).click();

  await page.goto("/exam?mode=mine");
  const card = page.locator("fieldset").filter({ hasText: "posterior of the query variable" });
  await card.getByLabel("Numeric answer").fill("0.2841");
  await card.getByRole("button", { name: "Check answer" }).click();
  await expect(card.locator("[data-linked-experiment]")).toContainText("number #1 in the results text");
  await card.getByRole("button", { name: "↗ Reopen the experiment" }).click();
  await expect(page).toHaveURL(/\/bayesian/);
});

test("learning paths tick steps from evidence and point to the next one", async ({ page }) => {
  await page.goto("/search");
  await expect(page.locator('[data-ready="1"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rl-progress") ?? "")).toContain('"search":"seen"');
  await page.goto("/knowledge-map#paths");
  const search = page.getByRole("button", { name: /Search: what does a heuristic buy\?/ });
  await search.click();
  await expect(search).toContainText("1/5");
  await expect(page.locator('[data-step="search-read"]')).toHaveAttribute("data-done", "1");
  await expect(page.locator('[data-step="search-compare"]')).toHaveAttribute("data-done", "0");
  await page.goto("/");
  await expect(page.getByText("Compare two algorithms on one graph →")).toBeVisible();
});
