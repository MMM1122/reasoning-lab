import { readFileSync } from "node:fs";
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

  // iterative deepening has its own pseudocode and shows its depth limit
  await page.getByLabel("Algorithm", { exact: true }).selectOption("iddfs");
  await expect(page.getByText("Iterative deepening (goal test on pop)")).toBeVisible();
  await page.getByRole("button", { name: "Run to end" }).first().click();
  await expect(page.getByText("depth limit", { exact: true })).toBeVisible();
  await expect(page.locator("[data-iddfs-overhead]")).toHaveAttribute("data-iddfs-overhead", "123456|111111");
  await expect(page.locator("[data-frontier-growth]")).toHaveAttribute("data-frontier-growth", /^1:2\/2\/2\|.*\|8:256\/9\/9$/);
  await expect(page.locator("[data-frontier-growth-table] tbody tr")).toHaveCount(8);

  // IDA* shows its f bound
  await page.getByLabel("Algorithm", { exact: true }).selectOption("idastar");
  await expect(page.getByText("IDA* (bound on f, goal test on pop)")).toBeVisible();
  await page.getByRole("button", { name: "Run to end" }).first().click();
  await expect(page.getByText("f bound", { exact: true })).toBeVisible();

  // bidirectional BFS marks its backward paths and names the join
  await page.getByLabel("Algorithm", { exact: true }).selectOption("bibfs");
  await expect(page.getByText("Bidirectional BFS (layer by layer)")).toBeVisible();
  await page.getByRole("button", { name: "Step forward" }).first().click();
  await expect(page.getByRole("cell", { name: /^← / }).first()).toBeVisible();
  await page.getByRole("button", { name: "Run to end" }).first().click();
  await expect(page.getByText("join", { exact: true })).toBeVisible();
  await expect(page.getByText(/Join at \S+: return path/)).toBeVisible();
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
  // the same search without grounding: same plan length, and it reports how many ground actions it ever built
  await page.getByRole("button", { name: "Lifted" }).click();
  await page.getByRole("button", { name: "▶ Plan without grounding" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (6 actions)");
  await expect(page.locator("[data-schema-result]")).toContainText("ground actions ever built");
  // lifted A* with the GraphPlan level: still 6 moves, and the heuristic's own unifications are reported
  await page.getByLabel("Schema planner").selectOption("astar-hlevel");
  await page.getByRole("button", { name: "▶ Plan without grounding" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (6 actions)");
  await expect(page.locator("[data-schema-result]")).toContainText("level unifications");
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

test("a multiple-choice question is answered by the row of a saved search comparison", async ({ page }) => {
  await page.goto("/search");
  await page.getByLabel("Algorithm", { exact: true }).selectOption("astar");
  await page.getByLabel("Compare with").selectOption("bfs");
  await page.getByRole("button", { name: "✎ Save experiment" }).first().click();
  await page.goto("/notebook#my-questions");
  const editor = page.locator("#my-questions");
  await editor.getByLabel("Question format").selectOption("mcq");
  await editor.locator("textarea").first().fill("On the saved graph, which algorithm expanded more nodes?");
  await editor.getByLabel("Linked experiment").selectOption({ index: 1 });
  await editor.getByLabel("Lowest or highest").selectOption("max");
  await editor.getByLabel("Result column").selectOption("expanded");
  // the expected winner, read from the rows the search lab saved (not hard-coded)
  const rows: { algorithm: string; expanded: number }[] = await page.evaluate(() => JSON.parse(localStorage.getItem("rl-notebook")!).state.entries[0].resultRows);
  expect(rows.map((r) => r.algorithm).sort()).toEqual(["A*", "BFS"]);
  expect(rows[0].expanded).not.toBe(rows[1].expanded);
  const winner = rows[0].expanded > rows[1].expanded ? rows[0].algorithm : rows[1].algorithm;
  const loser = winner === "A*" ? "BFS" : "A*";
  const preview = editor.locator("[data-linked-preview]");
  await expect(preview).toContainText(`= ${winner}`);
  await preview.getByRole("button", { name: `Write “${winner}” into option 1 and mark it correct` }).click();
  await expect(editor.getByLabel("Option 1", { exact: true })).toHaveValue(winner);
  await expect(editor.getByText("answer computed from this experiment")).toBeVisible();
  await editor.getByLabel("Option 2", { exact: true }).fill(loser);
  await expect(editor.getByText("answer computed from this experiment")).toBeHidden(); // editing options unlinks the answer
  await preview.getByRole("button", { name: "Mark option 1 correct" }).click();
  await expect(editor.getByText("answer computed from this experiment")).toBeVisible();
  await editor.locator("label", { hasText: "1 · Why it is correct" }).locator("textarea").fill("Read it off the saved comparison.");
  await editor.getByRole("button", { name: "Save question" }).click();

  await page.goto("/exam?mode=mine");
  const card = page.locator("fieldset").filter({ hasText: "which algorithm expanded more nodes" });
  await card.getByRole("button", { name: winner, exact: true }).click();
  await card.getByRole("button", { name: "Check answer" }).click();
  await expect(card.getByText("Correct.")).toBeVisible();
  await expect(card.locator("[data-linked-experiment]")).toContainText("algorithm of the row with the highest expanded");
});

test("a wrong answer points back to the experiment that revisits the idea", async ({ page }) => {
  await page.goto("/exam?topic=search");
  // search-7: greedy best-first is not optimal even with an admissible heuristic (answer: false)
  const card = page.locator("fieldset").filter({ hasText: "Greedy best-first search returns an optimal path whenever its heuristic is admissible." });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "certain" }).click();
  await card.getByRole("button", { name: "True", exact: true }).click();
  await card.getByRole("button", { name: "Check answer" }).click();
  await expect(card.locator('[data-remedy="search-heuristic"]')).toContainText("Break a heuristic");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rl-progress") ?? "")).toContain("search-7");
  await page.goto("/knowledge-map#paths");
  await expect(page.locator('[data-review-step="search-heuristic"]')).toContainText("1 missed: search-7");
  await page.goto("/");
  await expect(page.locator('[data-review-step="search-heuristic"]')).toContainText("Revisit · Break a heuristic");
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

test("a remedy opens the search lab on the preset the missed question is about", async ({ page }) => {
  await page.goto("/exam?topic=search");
  const card = page.locator("fieldset").filter({ hasText: "Greedy best-first search returns an optimal path whenever its heuristic is admissible." });
  await card.getByRole("button", { name: "True", exact: true }).click();
  await card.getByRole("button", { name: "Check answer" }).click();
  await card.getByRole("link", { name: "Open it on the “Misleading Heuristic” preset →" }).click();
  await expect(page).toHaveURL(/\/search\?preset=misleading#experiment/);
  await expect(page.getByLabel("Experiment preset")).toHaveValue("misleading");
});

test("the learner can choose which preset a remedy opens, and the choice is remembered", async ({ page }) => {
  const prompt = "Greedy best-first search returns an optimal path whenever its heuristic is admissible.";
  const answerWrong = async () => {
    const card = page.locator("fieldset").filter({ hasText: prompt });
    await card.getByRole("button", { name: "True", exact: true }).click();
    await card.getByRole("button", { name: "Check answer" }).click();
    return card;
  };
  await page.goto("/exam?topic=search");
  let card = await answerWrong();
  const remedy = card.locator('[data-remedy="search-heuristic"]');
  await expect(remedy).toHaveAttribute("data-remedy-source", "keywords");
  await remedy.getByLabel("setup to open").selectOption("inconsistent");
  await expect(remedy).toHaveAttribute("data-remedy-source", "question");
  await expect(remedy.getByRole("link", { name: "Open it on the “Inconsistent Heuristic” preset →" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rl-remedy-prefs") ?? "")).toContain('"search-7":"inconsistent"');
  await page.reload();
  card = await answerWrong();
  await expect(card.getByText("Your choice for this question, remembered on this device.")).toBeVisible();
  await page.goto("/");
  await expect(page.locator('a[data-review-step="search-heuristic"]')).toHaveAttribute("href", /preset=inconsistent/);
  await page.goto("/exam?topic=search");
  card = await answerWrong();
  await card.getByRole("button", { name: "forget my choice" }).click();
  await expect(card.locator('[data-remedy="search-heuristic"]')).toHaveAttribute("data-remedy-preset", "misleading");
  await card.getByRole("link", { name: "Open it on the “Misleading Heuristic” preset →" }).click();
  await expect(page.getByLabel("Experiment preset")).toHaveValue("misleading");
});

test("a saved experiment can be shared as a link and added to another browser's notebook", async ({ page, browser }) => {
  await page.goto("/search");
  await page.getByLabel("Algorithm", { exact: true }).selectOption("astar");
  await page.getByLabel("Compare with").selectOption("bfs");
  await page.getByRole("button", { name: "✎ Save experiment" }).first().click();
  await page.goto("/notebook");
  await page.getByRole("button", { name: "⧉ Share link" }).click();
  const url = await page.getByLabel("Share link").inputValue();
  expect(url).toMatch(/\/notebook#share=(z\.)?[A-Za-z0-9_-]+$/);

  // a different person: a fresh browser context with an empty notebook
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(url);
  const panel = p2.locator("[data-shared-experiment]");
  await expect(panel).toContainText("astar vs bfs");
  await expect(panel.getByLabel("Shared result rows")).toContainText("BFS");
  await panel.getByRole("button", { name: "+ Add a copy to my notebook" }).click();
  await expect(p2.getByText("Added a copy of the shared experiment to your notebook.")).toBeVisible();
  await expect(p2.getByLabel("Experiment name")).toHaveValue(/\(shared\)$/);
  await p2.getByRole("button", { name: "↗ Reopen this experiment in its laboratory" }).click();
  await expect(p2).toHaveURL(/\/search/);
  await expect(p2.getByLabel("Compare with")).toHaveValue("bfs");
  // a damaged link loads nothing
  await p2.goto(url.slice(0, -10) + "%%");
  await expect(p2.getByText("This share link is damaged or incomplete")).toBeVisible();
  await other.close();
});

test("lifted partial-order planning separates a variable instead of binding it", async ({ page }) => {
  await page.goto("/planning");
  await page.getByLabel("Lifted POP domain").selectOption("separation");
  const metrics = page.locator("[data-lifted-pop]");
  await expect(metrics).toContainText("separations used1");
  await expect(page.getByRole("list", { name: "Lifted refinement history" })).toContainText("require ?z#2 ≠ A");
  await expect(page.getByText(/Still free when the plan was complete: \?z#2/)).toBeVisible();
  await page.getByLabel("Lifted POP domain").selectOption("sussman");
  await expect(metrics).toContainText("steps3");
});

test("lifted GraphPlan builds the same graph as ground GraphPlan and reports both costs", async ({ page }) => {
  await page.goto("/planning");
  const status = page.locator("[data-graph-identical]");
  await expect(status).toHaveAttribute("data-graph-identical", "1");
  await expect(status).toContainText("Graph identical to ground GraphPlan");
  await expect(page.locator("[data-lifted-graphplan]")).toContainText("parallel steps3");
  await expect(page.getByRole("list", { name: "Lifted GraphPlan plan" })).toContainText("ToTable(C, A)");
  await page.getByLabel("Lifted GraphPlan domain").selectOption("gripper");
  await expect(status).toHaveAttribute("data-graph-identical", "1");
  await expect(page.locator("[data-lifted-graphplan]")).toContainText("ground actions18");
  await expect(page.getByRole("table", { name: "Lifted GraphPlan layers" }).locator("tbody tr")).toHaveCount(4);
});

test("several experiments can be shared in one link and added one by one or all at once", async ({ page, browser }) => {
  await page.goto("/search");
  await page.getByLabel("Algorithm", { exact: true }).selectOption("astar");
  await page.getByLabel("Compare with").selectOption("bfs");
  await page.getByRole("button", { name: "✎ Save experiment" }).first().click();
  await page.getByLabel("Algorithm", { exact: true }).selectOption("ucs");
  await page.getByLabel("Compare with").selectOption("dfs");
  await page.getByRole("button", { name: "✎ Save experiment" }).first().click();
  await page.goto("/notebook");
  await page.getByRole("button", { name: "⧉ Share several…" }).click();
  const picker = page.locator("[data-share-picker]");
  await picker.getByRole("button", { name: "Select all" }).click();
  await expect(picker).toContainText("2 selected");
  await picker.getByRole("button", { name: "⧉ Share 2 in one link" }).click();
  const url = await picker.getByLabel("Share link").inputValue();
  expect(url).toMatch(/\/notebook#share=(z\.)?[A-Za-z0-9_-]+$/);

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(url);
  const panel = p2.locator("[data-shared-experiment]");
  await expect(panel).toContainText("2 experiments shared with you");
  await expect(panel.locator("[data-shared-item]")).toHaveCount(2);
  await panel.locator("[data-shared-item]").first().getByRole("button", { name: "+ Add a copy to my notebook" }).click();
  await expect(panel.locator("[data-shared-item]").first()).toContainText("Added to your notebook");
  await panel.getByRole("button", { name: "+ Add all 1 to my notebook" }).click();
  await expect(p2.getByText("Added copies of 2 shared experiments to your notebook.")).toBeVisible();
  await expect.poll(() => p2.evaluate(() => (localStorage.getItem("rl-notebook") ?? "").match(/\(shared\)/g)?.length ?? 0)).toBe(2);
  await other.close();
});

test("a question in a share link can be tried out before adding anything, without recording progress", async ({ page }) => {
  const bi = (s: string) => ({ en: s, zh: s });
  const payload = {
    v: 1,
    entry: { name: "A* vs BFS", module: "search", configuration: null, results: "", resultRows: [{ algorithm: "A*", expanded: 5 }, { algorithm: "BFS", expanded: 12 }], researchQuestion: "", hypothesis: "", observations: "", interpretation: "", alternatives: "", nextExperiment: "" },
    question: {
      id: "search-my-try1", module: "search", kind: "mcq", tags: ["comparison"], experimentId: "shared",
      prompt: bi("In the shared run, which algorithm expanded fewer nodes?"), options: [bi("A*"), bi("BFS")], answer: 0,
      why: bi("See the expanded column."), whyNot: bi("BFS expanded 12."), assumption: bi("Same graph."), misconception: bi("BFS is always cheapest."),
      answerSource: { kind: "argbest", column: "expanded", best: "min", label: "algorithm" },
    },
  };
  const hash = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  await page.goto(`/notebook#share=${hash}`);
  const q = page.locator("[data-shared-question]");
  await q.getByRole("button", { name: "✎ Try answering it here" }).click();
  await q.getByRole("button", { name: "A*", exact: true }).click();
  await q.getByRole("button", { name: "Check answer" }).click();
  await expect(q.getByText("Correct.")).toBeVisible();
  await expect(q.locator("[data-linked-experiment]")).toContainText("of the shared experiment");
  await expect(q.getByText(/Try-out only/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("rl-progress") ?? "")).not.toContain("search-my-try1");
  expect(await page.evaluate(() => localStorage.getItem("rl-my-questions") ?? "")).not.toContain("search-my-try1");
});

test("the schema panel compares h_max, the GraphPlan level and h_FF, and h_FF overestimates on a tower of 4", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByLabel("Schema domain").selectOption("blocks");
  await page.getByRole("slider", { name: "blocks", exact: true }).fill("4");
  const box = page.locator("[data-heuristics-at-start]");
  await expect(box).toContainText("h_FF · first found5");
  await expect(box).toContainText("h_FF · serves most4");
  await expect(box).toContainText("h_max4");
  await expect(box).toContainText("GraphPlan level4");
  await box.getByText(/Relaxed plan, achievers first found/).click();
  await expect(box.getByRole("list", { name: "Relaxed plan (first found)" })).toContainText("Move(C, D, A)");
  await box.getByText(/Relaxed plan, achievers serves most/).click();
  const best = box.getByRole("list", { name: "Relaxed plan (serves most subgoals, then easiest)" });
  await expect(best).toContainText("Move(C, D, B)");
  await expect(best).not.toContainText("Move(C, D, A)");
});

test("heuristic accuracy along an optimal plan: h_FF's overestimates are flagged, and the table goes to the notebook", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByLabel("Schema domain").selectOption("blocks");
  await page.getByRole("slider", { name: "blocks", exact: true }).fill("4");
  const acc = page.locator("[data-heuristic-accuracy]");
  await acc.getByRole("button", { name: "▶ Measure along an optimal plan" }).click();
  await expect(acc).toContainText("4 actions");
  await expect(acc.locator('[data-accuracy-summary="hmax"]')).toContainText("0 / 5");
  await expect(acc.locator('[data-accuracy-summary="hlevel"]')).toContainText("0 / 5");
  await expect(acc.locator('[data-accuracy-summary="hffFirst"]')).toContainText("2 / 5");
  await expect(acc.locator('[data-accuracy-summary="hffFF"]')).toContainText("0 / 5");
  await expect(acc.locator('[data-accuracy-summary="hplus"]')).toContainText("0 / 5");
  await expect(acc.locator('[data-accuracy-summary="hadd"]')).toContainText("3 / 5");
  await expect(acc.getByRole("region", { name: "Heuristic values per state" })).toContainText("▲");
  await acc.getByRole("button", { name: "Save table to notebook" }).click();
  await expect(acc.getByRole("button", { name: "Saved ✓" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rl-notebook") ?? "")).toContain("heuristic accuracy");
  const stored = await page.evaluate(() => localStorage.getItem("rl-notebook") ?? "");
  expect(stored).toContain('"hffFF"');
});

test("schema planning runs in a background worker and can be stopped; the h_FF achiever rule is selectable", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByRole("slider", { name: "locations", exact: true }).fill("16");
  await page.getByRole("slider", { name: "packages", exact: true }).fill("8");
  await page.getByRole("slider", { name: "trucks", exact: true }).fill("4");
  await page.getByLabel("Schema planner").selectOption("bfs");
  await page.getByRole("button", { name: "Lifted" }).click();
  await page.getByRole("button", { name: "▶ Plan without grounding" }).click();
  await expect(page.getByText("Searching in a background worker")).toBeVisible();
  await expect(page.locator("[data-search-progress]")).toContainText("expansions · frontier");
  // the page still answers while the search runs
  await page.getByLabel("Schema planner").selectOption("astar-hff");
  await expect(page.getByLabel("h_FF achiever choice")).toBeVisible();
  await page.getByRole("button", { name: "■ Stop planning" }).click();
  await expect(page.getByRole("button", { name: "▶ Plan without grounding" })).toBeEnabled();
  await expect(page.locator("[data-schema-result]")).toHaveCount(0);
  // a small instance with the "serves most" rule finishes and says which rule it used
  await page.getByLabel("Schema domain").selectOption("blocks");
  await page.getByRole("slider", { name: "blocks", exact: true }).fill("4");
  await page.getByLabel("h_FF achiever choice").selectOption("ff");
  await page.getByRole("button", { name: "▶ Plan without grounding" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (4 actions)");
  await expect(page.locator("[data-schema-result]")).toContainText("serves most open subgoals");
});

test("weighted A* checks the w × optimal bound against plain A*", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByLabel("Schema planner").selectOption("astar-hmax");
  await page.getByRole("slider", { name: "weight w (f = g + w·h)" }).fill("3");
  await page.getByRole("button", { name: "▶ Ground and plan" }).click();
  const check = page.locator("[data-weighted-check]");
  await expect(check).toContainText("Bound holds: 12 ≤ 3 × 12 = 36");
  await expect(check).toContainText("w = 1: plan / expanded12 / 912");
  await expect(check).toContainText("w = 3: plan / expanded12 / 186");
});

test("heuristic accuracy on sampled states: seeded walks, admissible heuristics never above h*, rows saved", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByLabel("Schema domain").selectOption("gripper");
  await page.getByRole("slider", { name: "balls", exact: true }).fill("3");
  const acc = page.locator("[data-heuristic-accuracy]");
  await acc.getByRole("button", { name: "Sampled states" }).click();
  await acc.getByRole("slider", { name: "samples" }).fill("10");
  await acc.getByRole("button", { name: "▶ Measure on sampled states" }).click();
  await expect(acc).toContainText("states measured10");
  for (const k of ["hmax", "hlevel", "hplus"]) await expect(acc.locator(`[data-accuracy-summary="${k}"]`)).toContainText("0 / 10");
  await acc.getByRole("button", { name: "Save table to notebook" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rl-notebook") ?? "")).toContain("heuristic-accuracy-sampled");
});

test("landmarks are marked on the relaxed planning graph, and a question can name the worst heuristic from the saved summary", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await expect(page.locator("[data-landmarks-note]").first()).toContainText("landmark");
  await expect(page.locator("[data-landmark]").first()).toBeVisible();
  await page.getByLabel("Schema domain").selectOption("blocks");
  await page.getByRole("slider", { name: "blocks", exact: true }).fill("4");
  const acc = page.locator("[data-heuristic-accuracy]");
  await acc.getByRole("button", { name: "▶ Measure along an optimal plan" }).click();
  await expect(acc.locator('[data-accuracy-summary="hlmhs"]')).toContainText("0 / 5");
  await expect(acc.locator('[data-accuracy-summary="hlm"]')).toContainText("3 / 5");
  await acc.getByRole("button", { name: "Save summary by heuristic" }).click();
  await expect(acc.locator("[data-summary-saved]")).toBeVisible();
  await page.goto("/notebook#my-questions");
  const editor = page.locator("#my-questions");
  await editor.getByLabel("Question format").selectOption("mcq");
  await editor.locator("textarea").first().fill("Along the optimal plan, which heuristic had the largest single overestimate?");
  await editor.getByLabel("Linked experiment").selectOption({ index: 1 });
  await editor.getByLabel("Lowest or highest").selectOption("max");
  await editor.getByLabel("Result column").selectOption("worstOver");
  await expect(editor.locator("[data-linked-preview]")).toContainText("= h_add");
});

test("A* with landmarks plans ground-first and lifted, and one state's numbers can be explained", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByLabel("Schema domain").selectOption("blocks");
  await page.getByRole("slider", { name: "blocks", exact: true }).fill("4");
  await page.getByLabel("Schema planner").selectOption("astar-hlm");
  await page.getByRole("button", { name: "▶ Ground and plan" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (4 actions)");
  await page.getByRole("button", { name: "Lifted" }).click();
  await expect(page.locator("[data-lifted-landmarks]")).toBeVisible();
  await page.getByRole("button", { name: "▶ Plan without grounding" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (4 actions)");
  await expect(page.locator("[data-schema-result]")).toContainText("unifications for each state's relaxed actions");
  await page.getByRole("button", { name: "Ground first" }).click();
  await page.getByLabel("Schema planner").selectOption("ucs");
  await page.getByRole("button", { name: "Lifted" }).click();
  await expect(page.locator("[data-ground-only]")).toBeVisible();
  await expect(page.getByRole("button", { name: "▶ Plan without grounding" })).toBeDisabled();

  const acc = page.locator("[data-heuristic-accuracy]");
  await acc.getByRole("button", { name: "▶ Measure along an optimal plan" }).click();
  await expect(acc.locator('[data-accuracy-summary="hlmocp"]')).toContainText("0 / 5");
  await acc.getByRole("button", { name: "Explain the numbers of state 0" }).click();
  const ex = acc.locator("[data-explain-state]");
  await expect(ex).toContainText("h_add = 2 + 4 + 6 = 12");
  await expect(ex).toContainText("Landmarks (7): uniform split 3.5, optimal split 4, hitting set 4");
  await expect(ex).toContainText("h⁺: a shortest relaxed plan (4)");
});

test("LM-cut plans ground-first and explains its cuts", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByLabel("Schema domain").selectOption("blocks");
  await page.getByRole("slider", { name: "blocks", exact: true }).fill("4");
  await page.getByLabel("Schema planner").selectOption("astar-lmcut");
  await page.getByRole("button", { name: "▶ Ground and plan" }).click();
  await expect(page.locator("[data-schema-result]")).toContainText("Plan (4 actions)");
  const acc = page.locator("[data-heuristic-accuracy]");
  await acc.getByRole("button", { name: "▶ Measure along an optimal plan" }).click();
  await expect(acc.locator('[data-accuracy-summary="hlmcut"]')).toContainText("0 / 5");
  await acc.getByRole("button", { name: "Explain the numbers of state 0" }).click();
  await expect(acc.locator("[data-explain-state]")).toContainText("LM-cut = 4");
  await expect(acc.locator("[data-explain-pdb]")).toContainText("Pattern databases = 4");
});

test("heuristic league: predict first, then every guide on the same seeded instances", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const league = page.locator("[data-league]");
  await league.getByRole("slider", { name: "instances" }).fill("5");
  const runButton = league.getByRole("button", { name: "▶ Run 5 guides on 5 instances" });
  await expect(runButton).toBeDisabled();
  await league.getByLabel("Predicted winner").selectOption("astar-lmcut");
  await runButton.click();
  await expect(league.locator("[data-league-verdict]")).toContainText("You predicted A* · LM-cut; the fewest expansions on average came from A* · h_FF (inadmissible).");
  await expect(league.locator('[data-league-row="bfs"]')).toContainText("27.2");
  await expect(league.locator('[data-league-row="astar-lmcut"]')).toContainText("3.0");
  await expect(league.locator('[data-league-row="astar-hff"]')).toContainText("2.8");
  const dl = page.waitForEvent("download");
  await league.getByRole("button", { name: "Export per-seed CSV" }).click();
  expect((await dl).suggestedFilename()).toBe("planning-league-blocks-seeds-1-5.csv");
  await league.getByRole("button", { name: "Save summary to notebook" }).click();
  await expect(league.getByRole("button", { name: "Saved ✓" })).toBeVisible();
});

test("league size sweep: the same seeds at each size, chart and table", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const league = page.locator("[data-league]");
  await league.getByRole("slider", { name: "instances" }).fill("5");
  await league.getByRole("button", { name: "▶ Sweep blocks 3–4" }).click();
  const sweep = league.locator("[data-sweep]");
  await expect(sweep.locator('[data-sweep-cell="4-bfs"]')).toContainText("27.2");
  await expect(sweep.locator('[data-sweep-size="3"]')).toContainText("5 / 5");
  await expect(sweep.locator(".recharts-line")).toHaveCount(5);
  const dl = page.waitForEvent("download");
  await sweep.getByRole("button", { name: "Export sweep CSV" }).click();
  expect((await dl).suggestedFilename()).toBe("planning-league-sweep-blocks-blocks-3-4.csv");
});

test("road lengths as costs: BFS finds the fewest actions, uniform-cost search the cheapest plan", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByRole("slider", { name: "locations", exact: true }).fill("6");
  await page.getByRole("slider", { name: "packages", exact: true }).fill("2");
  await page.getByText("Drive costs the road length (1–5)").click();
  await expect(page.locator("[data-road-costs]")).toBeVisible();
  await page.getByLabel("Schema planner").selectOption("ucs");
  await page.getByRole("button", { name: "▶ Ground and plan" }).click();
  const res = page.locator("[data-schema-result]");
  await expect(res).toContainText("plan cost17");
  await page.getByLabel("Schema planner").selectOption("astar-hmax");
  await page.getByRole("button", { name: "Lifted" }).click();
  await page.getByRole("button", { name: "▶ Plan without grounding" }).click();
  await expect(res).toContainText("plan cost17");
  const acc = page.locator("[data-heuristic-accuracy]");
  await acc.getByRole("button", { name: "▶ Measure along an optimal plan" }).click();
  await expect(acc.locator("[data-accuracy-costs]")).toBeVisible();
  await expect(acc.locator('[data-accuracy-summary="hpdb"]')).toContainText("0 / 9");

  const league = page.locator("[data-league]");
  await league.getByLabel("League domain").selectOption("road");
  await league.getByRole("slider", { name: "instances" }).fill("6");
  await league.getByLabel("Road lengths as costs (league)").check();
  await league.getByLabel("Predicted winner").selectOption("ucs");
  await league.getByRole("button", { name: "▶ Run 6 guides on 6 instances" }).click();
  await expect(league.locator("[data-league-costs]")).toContainText("costlier than the cheapest on 2 of 6 instances");
  await expect(league.locator('[data-league-row="bfs"]')).toContainText("4 / 6");
  await expect(league.locator('[data-league-row="ucs"]')).toContainText("6 / 6");
});

test("pattern designer: pick the goal pattern, build its table and run A* with it", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const d = page.locator("[data-pattern-designer]");
  await d.getByRole("button", { name: "Start from the first goal's pattern" }).click();
  await d.getByLabel("Pattern prediction").selectOption("never");
  await expect(d.locator("[data-pattern-prediction]")).toContainText("It never falls");
  await d.getByRole("button", { name: "▶ Build the table and run A* (6 facts)" }).click();
  const res = d.locator("[data-pattern-result]");
  await expect(res).toContainText("abstract states16");
  await expect(res).toContainText("h(start)4");
  await expect(res).toContainText("A* with this pattern10 expanded");
  await expect(res).toContainText("uniform-cost search24 expanded");
  await d.getByLabel("Robot(RoomB)").uncheck();
  await d.getByRole("button", { name: "▶ Build the table and run A* (5 facts)" }).click();
  await expect(d.locator("[data-pattern-history]")).toBeVisible();
});

test("planning as SAT: predict, encode Package Delivery and decode a 5-step parallel plan", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const s = page.locator("[data-satplan]");
  await s.getByLabel("SAT problem").selectOption("delivery");
  const go = s.getByRole("button", { name: "▶ Encode and solve, horizon 0, 1, 2, …" });
  await expect(go).toBeDisabled();
  await s.getByLabel("SAT prediction").selectOption("le");
  await go.click();
  await expect(s.locator("[data-satplan-verdict]")).toContainText("first satisfiable horizon is 5 and BFS needs 6 actions");
  await expect(s.locator('[data-satplan-horizon="4"]')).toContainText("unsatisfiable");
  await expect(s.locator('[data-satplan-horizon="5"]')).toContainText("satisfiable");
  await expect(s.getByRole("list", { name: "Parallel plan" }).locator("li")).toHaveCount(5);
  await expect(s.locator("[data-cdcl-learned]")).toContainText("not all of: ");
  await expect(s.locator('[data-satplan-horizon="4"] [data-cdcl-decisions]')).toHaveText("3");
});

test("three SAT solvers on one budget of literals read: only watched CDCL finds the robot's plan within a million", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const b = page.locator("[data-satbudget]");
  const go = b.getByRole("button", { name: "▶ Run 3 solvers on one budget" });
  await expect(go).toBeDisabled();
  await b.getByLabel("Budget prediction").selectOption("cdcl");
  await go.click();
  await expect(b.locator("[data-satbudget-verdict]")).toHaveAttribute("data-satbudget-verdict", "watched");
  await expect(b.locator("[data-satbudget-verdict]")).toContainText("not what you predicted");
  await expect(b.locator('[data-satbudget-row="cdcl-watched"]')).toHaveAttribute("data-reads", "571737");
  await expect(b.locator('[data-satbudget-row="dpll"]')).toHaveAttribute("data-solved", "0");
  await expect(b.locator("[data-satbudget-result] .recharts-line")).toHaveCount(3);
});

test("CDCL choosing: the heap repeats the scan's decisions for less work; phase saving reads more on the robot", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const c = page.locator("[data-cdclchoice]");
  const go = c.getByRole("button", { name: "▶ Run 4 ways of choosing" });
  await expect(go).toBeDisabled();
  await c.getByLabel("Choice formulas").selectOption("gripper3");
  await c.getByLabel("Luby restarts (choice)").uncheck();
  await c.getByLabel("Phase saving prediction").selectOption("fewer");
  await expect(go).toBeDisabled();
  await c.getByLabel("Phase scope prediction").selectOption("actions");
  await go.click();
  await expect(c.locator("[data-cdclchoice-verdict]")).toHaveAttribute("data-cdclchoice-verdict", "more", { timeout: 30000 });
  await expect(c.locator("[data-cdclchoice-verdict]")).toContainText("not what you predicted");
  await expect(c.locator('[data-cdclchoice-row="heap"]')).toHaveAttribute("data-reads", "571737");
  await expect(c.locator('[data-cdclchoice-row="scan"]')).toHaveAttribute("data-choice", "247236");
  await expect(c.locator("[data-cdclchoice-heap]")).toHaveAttribute("data-cdclchoice-heap", "3.50");
  await expect(c.locator("[data-cdclchoice-result] .recharts-bar-rectangle")).toHaveCount(8);
  await expect(c.locator("[data-cdclchoice-scope-verdict]")).toHaveAttribute("data-cdclchoice-scope-verdict", "facts");
  await expect(c.locator('[data-cdclchoice-scope="facts"]')).toHaveAttribute("data-reads", "847878");
  await expect(c.locator("[data-cdclchoice-skip]")).toHaveAttribute("data-cdclchoice-skip", "same");
  await expect(c.locator("[data-cdclchoice-skip]")).toContainText("without restarts it cannot");
  // both phase rules together on the robot, no restarts: inert against action-only phase saving
  await expect(c.locator("[data-cdclchoice-actions-recent]")).toHaveAttribute("data-cdclchoice-actions-recent", "0%|0%");
  await expect(c.locator("[data-cdclchoice-actions-recent]")).toHaveAttribute("data-verdict", "inert");
  // the decay sweep: the winning phase rule changes with the decay
  await expect(c.locator("[data-cdclchoice-decay]")).toHaveAttribute("data-cdclchoice-decay", "actions|all|none|all");
  await expect(c.locator("[data-cdclchoice-decay]")).toContainText("is not a property of phase saving alone");
  await expect(c.locator("[data-cdclchoice-decay]")).toHaveAttribute("data-cdclchoice-decay-probe", "+191%|+127%|+109%");
  await expect(c.locator("[data-cdclchoice-decay]")).toHaveAttribute("data-cdclchoice-decay-race", "+297%|+286%|+251%");
  await expect(c.locator("[data-cdclchoice-restarts]")).toHaveAttribute("data-cdclchoice-restarts", "all|actions|none|none|actions|none|actions");
  await expect(c.locator("[data-cdclchoice-restarts]")).toHaveAttribute("data-best", "luby-16|all");
  await expect(c.locator("[data-cdclchoice-adaptive]")).toHaveAttribute("data-cdclchoice-adaptive", "loses");
  await expect(c.locator("[data-cdclchoice-adaptive]")).toHaveAttribute("data-standard-restarts", "0");
  await expect(c.locator("[data-cdclchoice-heldout]")).toHaveCount(0);
  // random batch with restarts: the three rephasing targets, WalkSAT included
  await c.getByLabel("Choice formulas").selectOption("random");
  await c.getByLabel("Luby restarts (choice)").check();
  await c.getByLabel("Phase saving prediction").selectOption("fewer");
  await go.click();
  const rr = c.locator("[data-cdclchoice-rephase-random]");
  await expect(rr.locator('[data-cdclchoice-scope="rephase-walk"]')).toHaveAttribute("data-reads", "2768955", { timeout: 60000 });
  await expect(rr.locator('[data-cdclchoice-scope="all"]')).toHaveAttribute("data-reads", "2569175");
  await expect(rr.locator("[data-cdclchoice-rephase]")).toHaveAttribute("data-cdclchoice-rephase", "between");
  await expect(rr.locator("[data-cdclchoice-rephase]")).toContainText("It beats trying true every time but not plain phase saving");
  await expect(rr.locator("[data-cdclchoice-rephase]")).toContainText("The WalkSAT target read 2,768,955");
  await expect(rr.locator("[data-cdclchoice-reuse]")).toHaveAttribute("data-cdclchoice-reuse", "+2.8%|+1.6%");
  await expect(rr.locator("[data-cdclchoice-recent]")).toHaveAttribute("data-cdclchoice-recent", "+0.1%");
  await expect(c.locator("[data-cdclchoice-decay]")).toHaveAttribute("data-cdclchoice-decay", "all|none|all|all");
  await expect(c.locator("[data-cdclchoice-decay]")).toHaveAttribute("data-cdclchoice-decay-probe", "+84%|+94%");
  await expect(c.locator("[data-cdclchoice-decay]")).toHaveAttribute("data-cdclchoice-decay-race", "+218%|+234%");
  await expect(c.locator("[data-cdclchoice-restarts]")).toHaveAttribute("data-cdclchoice-restarts", "all|all|all|all|all|all|all");
  await expect(c.locator("[data-cdclchoice-restarts]")).toHaveAttribute("data-best", "glucose-1-w20|all");
  await expect(c.locator("[data-cdclchoice-adaptive]")).toHaveAttribute("data-cdclchoice-adaptive", "wins");
  await expect(c.locator("[data-cdclchoice-heldout]")).toHaveAttribute("data-cdclchoice-heldout", "geometric-32x1.2|all");
  await expect(c.locator("[data-cdclchoice-heldout]")).toHaveAttribute("data-batch-best-rank", "8");
  await expect(c.locator("[data-cdclchoice-heldout]")).toContainText("The winner does not hold up");
  const ci = c.locator("[data-restartci]");
  await ci.getByLabel("Restart reliability prediction").selectOption("none");
  await ci.getByRole("button", { name: "▶ 14 restart settings on 100 formulas" }).click();
  await expect(ci.locator("[data-restartci-verdict]")).toHaveAttribute("data-restartci-verdict", "few", { timeout: 120000 });
  await expect(ci.locator("[data-restartci-verdict]")).toHaveAttribute("data-cheaper", "luby-16|all");
  await expect(ci.locator("[data-restartci-verdict]")).toHaveAttribute("data-dearer", "luby-400|none,glucose-0.8|none");
  await expect(ci.locator('[data-restartci-row="luby-16|all"]')).toHaveAttribute("data-ratio", "0.836");
  const pr = c.locator("[data-planrestart]");
  await pr.getByLabel("Planning restart prediction").selectOption("all");
  await pr.getByRole("button", { name: "▶ 3 settings on 4 planning problems × 30 instances" }).click();
  await expect(pr.locator("[data-planrestart-verdict]")).toHaveAttribute("data-planrestart-verdict", "some", { timeout: 60000 });
  await expect(pr.locator("[data-planrestart-verdict]")).toHaveAttribute("data-cheaper", "robot-3|robot-4");
  await expect(pr.locator("[data-planrestart-verdict]")).toHaveAttribute("data-dearer", "towers-5|road-5");
  await expect(pr.locator('[data-planrestart-row="road-5"] [data-setting="luby-16-all"]')).toHaveAttribute("data-ratio", "1.26");
  const ps = c.locator("[data-planselect]");
  await ps.getByLabel("Per-family choice prediction").selectOption("all");
  await ps.getByRole("button", { name: "▶ Pick on 15, test on 15, per problem" }).click();
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-planselect-verdict", "some", { timeout: 60000 });
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-picks", "luby-32-all|luby-16-all|luby-32-all|default");
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-cheaper", "robot-4");
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-global-cheaper", "0");
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-shares", "0.86|0.39|0.51|0.82");
  await ps.getByLabel("Training instances", { exact: true }).selectOption("30");
  await ps.getByRole("button", { name: "▶ Pick on 30, test on 30, per problem" }).click();
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-n", "30", { timeout: 90000 });
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-cheaper", "robot-3|robot-4");
  await expect(ps.locator("[data-planselect-verdict]")).toHaveAttribute("data-picks", "luby-16-all|luby-16-all|default|luby-16-none");
  await expect(c.locator('[data-cdclchoice-decay-row="0.95"] [data-reads="2569175"]')).toHaveCount(1);
});

test("a pre-registered notebook entry: plan, size it from a pilot, lock it, then add results", async ({ page }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const pr = page.locator("[data-prereg]");
  await expect(pr).toHaveAttribute("data-prereg", "draft");
  const results = page.getByRole("textbox", { name: "Results", exact: true });
  await expect(results).toBeDisabled();
  const lock = pr.getByRole("button", { name: "🔒 Lock the pre-registration" });
  await expect(lock).toBeDisabled();
  await pr.getByLabel("Hypothesis to test").fill("The selection rule solves more instances than the prior.");
  await pr.getByLabel("Test and outcome measure").fill("Paired sign test on seeds 361–780, two-sided, alpha 0.05.");
  await pr.getByLabel("Decision rule").fill("Support if p < 0.05 with more rescues than losses; no looks before the end.");
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("32% power; 80% power needs 420 instances");
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await expect(pr.getByLabel("Sample size and how it was chosen")).toHaveValue(/420 instances/);
  await lock.click();
  await expect(pr).toHaveAttribute("data-prereg", "locked");
  await expect(pr.getByLabel("Hypothesis to test")).not.toBeEditable();
  await expect(results).toBeEnabled();
  await results.fill("14 rescued, 3 lost, p = 0.013.");
  await expect(pr.locator("[data-prereg-structured]")).toHaveAttribute("data-prereg-structured", "sign|420");
  const report = pr.locator("[data-prereg-report]");
  await report.getByLabel("Outcome wins").fill("14");
  await report.getByLabel("Outcome losses").fill("3");
  await expect(report).toHaveAttribute("data-prereg-report", "support");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");
  await expect(report.locator("[data-report-test]")).toHaveAttribute("data-report-test", "true");
  await report.getByLabel("Outcome n").fill("180");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "false");
  await report.getByLabel("Outcome n").fill("420");
  await page.reload();
  await expect(page.locator("[data-prereg]")).toHaveAttribute("data-prereg", "locked");
  await expect(page.locator("[data-prereg-report]")).toHaveAttribute("data-prereg-report", "support");
  // a textarea's initial text joins its label's text content after a reload, so find it by its accessible name
  await expect(page.getByRole("textbox", { name: "Results", exact: true })).toHaveValue("14 rescued, 3 lost, p = 0.013.");
});

test("a pre-registration planned as one of several tries spends its share of a 5% budget", async ({ page }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("The selection rule solves more instances than the prior.");
  await pr.getByLabel("Test and outcome measure").fill("Paired sign test on fresh seeds, two-sided.");
  await pr.getByLabel("Decision rule").fill("Support if p is below this try's share of the budget, with more rescues than losses.");
  await pr.getByRole("button", { name: "Compute" }).click();
  const at5 = Number((await pr.locator("[data-prereg-plan]").textContent())!.match(/needs (\d+) instances/)![1]);
  await pr.getByLabel("Part of a planned sequence of tries").check();
  const b = pr.locator("[data-prereg-budget]");
  await expect(b).toHaveAttribute("data-prereg-budget", /^\d+\|\d+\|even\|/);
  await pr.getByRole("spinbutton", { name: "Planned tries" }).fill("4");
  await pr.getByRole("spinbutton", { name: "This try" }).fill("2");
  await pr.getByLabel("Spending rule").selectOption("front");
  await expect(b).toHaveAttribute("data-prereg-budget", "4|2|front|0.0125");
  await expect(b).toContainText("1.25% left for later tries");
  await pr.getByRole("button", { name: "Compute" }).click();
  const plan = pr.locator("[data-prereg-plan]");
  await expect(plan).toContainText("Try 2 of 4 in a planned 5% budget, front-loaded (halving)");
  const n = Number((await plan.textContent())!.match(/needs (\d+) instances/)![1]);
  // a smaller α asks for more instances from the same pilot
  expect(n).toBeGreaterThan(at5);
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(pr).toHaveAttribute("data-prereg", "locked");
  await expect(pr.locator("[data-prereg-structured]")).toHaveAttribute("data-prereg-structured", `sign|${n}`);
  await expect(pr).toContainText("1.25% is left for the later tries");
  // an interval plan keeps α = 0.05
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const pr2 = page.locator("[data-prereg]").first();
  await pr2.getByLabel("Power calculation").selectOption("ratio");
  await pr2.getByLabel("Part of a planned sequence of tries").check();
  await expect(pr2.locator("[data-prereg-budget]")).toHaveAttribute("data-prereg-budget", "ratio");
});

test("tries named as one sequence: the calculator and the reports panel add up what it has spent and flag a repeated try", async ({ page }) => {
  await page.goto("/notebook");
  const register = async (index: string) => {
    await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
    const pr = page.locator("[data-prereg]").first();
    await pr.getByLabel("Hypothesis to test").fill("The selection rule solves more instances than the prior.");
    await pr.getByLabel("Test and outcome measure").fill("Paired sign test on fresh seeds, two-sided.");
    await pr.getByLabel("Decision rule").fill("Support if p is below this try's share, with more rescues than losses.");
    await pr.getByLabel("Part of a planned sequence of tries").check();
    await pr.getByRole("spinbutton", { name: "Planned tries" }).fill("3");
    await pr.getByRole("spinbutton", { name: "This try" }).fill(index);
    await pr.getByLabel("Spending rule").selectOption("front");
    await pr.getByLabel("Sequence name").fill("selection rule");
    return pr;
  };
  const first = await register("1");
  await expect(first.locator("[data-prereg-sequence]")).toHaveAttribute("data-prereg-sequence", "0|2.5|");
  await first.getByRole("button", { name: "Compute" }).click();
  await expect(first.locator("[data-prereg-plan]")).toContainText('Sequence "selection rule". Try 1 of 3');
  await first.getByRole("button", { name: "↓ Use this size" }).click();
  await first.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(first).toHaveAttribute("data-prereg", "locked");
  // the first try's outcome: weighted Holm within the sequence doubles its p (weight 1/2, the untried tries at p = 1)
  const rep = first.locator("[data-prereg-report]");
  await rep.getByLabel("Outcome wins").fill("48");
  await rep.getByLabel("Outcome losses").fill("21");
  await rep.getByLabel("Outcome n").fill("1120");
  await expect(page.locator('[data-reports-sequence="selection rule"] [data-reports-sequence-holm]')).toHaveAttribute("data-reports-sequence-holm", "1:0.0031");
  // the sequence's own Markdown report
  const [md] = await Promise.all([page.waitForEvent("download"), page.locator('[data-reports-sequence-md="selection rule"]').click()]);
  expect(md.suggestedFilename()).toBe("sequence-selection-rule.md");
  const mdText = await (await md.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(mdText).toContain('# Sequence "selection rule"');
  expect(mdText).toMatch(/\| 1 \| .* \| 2\.5% \| \d+ \| 0\.0016 \| 0\.0031 \| support \|/);
  const second = await register("1");
  const sq = second.locator("[data-prereg-sequence]");
  await expect(sq).toHaveAttribute("data-prereg-sequence", "1|5|repeat");
  await expect(sq).toContainText("try 1 is already locked");
  await second.getByRole("spinbutton", { name: "This try" }).fill("2");
  await expect(sq).toHaveAttribute("data-prereg-sequence", "1|3.75|");
  await second.getByLabel("Spending rule").selectOption("even");
  await expect(sq).toHaveAttribute("data-prereg-sequence", /^1\|4\.167\|rule$/);
  const panel = page.locator('[data-reports-sequence="selection rule"]');
  await expect(panel).toHaveAttribute("data-spent", "2.5");
  await expect(panel).toHaveAttribute("data-problems", "");
  await expect(panel).toContainText("3 tries, front-loaded");
  // each locked try links to its entry (the second, still a draft, is not listed yet)
  await expect(panel.locator("[data-reports-sequence-try]")).toHaveCount(1);
  await page.evaluate(() => history.replaceState(null, "", "#"));
  await panel.locator('[data-reports-sequence-try="1"]').click();
  await expect(page).toHaveURL(/#[^#]+$/);
  // in Chinese the report is written in Chinese and its file name says so
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  const btn = page.locator('[data-reports-sequence-md="selection rule"]');
  await expect(btn).toHaveAttribute("data-lang", "zh");
  const [zh] = await Promise.all([page.waitForEvent("download"), btn.click()]);
  expect(zh.suggestedFilename()).toBe("sequence-selection-rule.zh.md");
  const zhText = await (await zh.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(zhText).toContain("# 序列“selection rule”");
  expect(zhText).toContain("| 尝试 | 条目 | α 份额 | 计划 n | p | 加权 Holm | 结论 |");
  expect(zhText).toContain("| 支持 |");
});

test("the fifth try: planned at its 2.5% share of a fresh budget and run once on seeds 1533–2652", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const f = p.locator("[data-priorcv] [data-select-fifth]");
  await expect(f.locator("[data-select-fifth-plan]")).toHaveAttribute("data-select-fifth-plan", /^1120\|0\.025\|1533\|2652\|80\./);
  await f.getByLabel("Fifth try prediction").selectOption("direction");
  await f.getByRole("button", { name: "▶ Run the fifth try once on 1120 fresh seeds (1533–2652)" }).click();
  const v = f.locator("[data-select-fifth-verdict]");
  await expect(v).toHaveAttribute("data-select-fifth-verdict", "clear", { timeout: 270000 });
  await expect(v).toHaveAttribute("data-only", "48/21");
  await expect(v).toContainText("not what you predicted");
  await expect(v).toContainText("It would also pass had 5% been split evenly over all five tries");
  // the exploratory look: every loss lies above the split
  const where = f.locator("[data-select-where]");
  await expect(where).toHaveAttribute("data-select-where", "22/0|26/21");
  await expect(where).toHaveAttribute("data-pairs", "ff>gc:22/0,gc>ff:26/21");
  await expect(where.locator('[data-where-row="6"]')).toHaveAttribute("data-only", "3/14");
  await expect(where).toContainText("Most losses sit at h_FF = 6 (14 of 21)");
});

test("try 2: the pilot at budget 300 reproduces the recorded 10 against 2", async ({ page }) => {
  test.setTimeout(200_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const t2 = p.locator("[data-priorcv] [data-select-try2]");
  await expect(t2.locator("[data-select-try2-plan]")).toHaveAttribute("data-select-try2-plan", /^2540\|0\.0125\|2653\|5192\|80\./);
  await t2.getByRole("button", { name: "▶ Pilot at 300 on seeds 361–780 (exploratory)" }).click();
  await expect(t2.locator("[data-select-try2-pilot]")).toHaveAttribute("data-select-try2-pilot", "10/2", { timeout: 180000 });
});

test("try 2: the rule at budget 300 run once on seeds 2653–5192 passes its 1.25% share", async ({ page }) => {
  test.setTimeout(420_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const t2 = p.locator("[data-priorcv] [data-select-try2]");
  await t2.getByLabel("Try 2 prediction").selectOption("clear");
  await t2.getByRole("button", { name: "▶ Run try 2 once on 2540 fresh seeds (2653–5192)" }).click();
  const v = t2.locator("[data-select-try2-verdict]");
  await expect(v).toHaveAttribute("data-select-try2-verdict", "clear", { timeout: 400000 });
  await expect(v).toHaveAttribute("data-only", "85/32");
  await expect(v).toHaveAttribute("data-holm", "0.0023|0");
  await expect(v).toContainText("as you predicted");
});

test("try 3: the exploratory pilot of the variant reproduces the recorded 28 against 4", async ({ page }) => {
  test.setTimeout(200_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const t3 = p.locator("[data-priorcv] [data-select-try3]");
  await expect(t3.locator("[data-select-try3-plan]")).toHaveAttribute("data-select-try3-plan", /^1120\|0\.0125\|5193\|6312\|8\d\./);
  await t3.getByRole("button", { name: "▶ Pilot the variant on seeds 1533–2652 (exploratory)" }).click();
  await expect(t3.locator("[data-select-try3-pilot]")).toHaveAttribute("data-select-try3-pilot", "28/4", { timeout: 180000 });
});

test("try 3: the variant run once on seeds 5193–6312 passes the sequence's last 1.25%", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const t3 = p.locator("[data-priorcv] [data-select-try3]");
  await t3.getByLabel("Try 3 prediction").selectOption("clear");
  await t3.getByRole("button", { name: "▶ Run try 3 once on 1120 fresh seeds (5193–6312)" }).click();
  const v = t3.locator("[data-select-try3-verdict]");
  await expect(v).toHaveAttribute("data-select-try3-verdict", "clear", { timeout: 220000 });
  await expect(v).toHaveAttribute("data-only", "30/7");
  await expect(v).toHaveAttribute("data-differ", "100");
  await expect(v).toHaveAttribute("data-holm", "0.0016|0|0.0006");
  await expect(v).toContainText("all three stand");
});

test("the estimation curve of the rescue share from budget 250 to 375, and the study summary download", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const c = p.locator("[data-priorcv] [data-select-curve]");
  await c.getByLabel("Curve prediction").selectOption("falls");
  await c.getByRole("button", { name: "▶ Estimate the share at 5 budgets on 1000 fresh seeds" }).click();
  const r = c.locator("[data-select-curve-result]");
  await expect(r).toHaveAttribute("data-outcome", "falls", { timeout: 220000 });
  await expect(r).toHaveAttribute("data-rows", "250:49/8|300:38/9|325:34/11|350:29/11|375:27/11");
  await expect(r.locator("[data-curve-row]")).toHaveCount(5);
  await expect(r.locator("[data-selcurve-point]")).toHaveCount(5);
  await expect(r).toContainText("as you predicted");
  await expect(r.locator("[data-select-curve-ff]")).toHaveAttribute("data-select-curve-ff", /^250:22\/0:27\/8\|/);
  await expect(r.locator("[data-select-curve-ff]")).toHaveAttribute("data-swing", "7");
  await expect(r.locator('[data-ff-row="7"]')).toHaveAttribute("data-cells", "9/3|4/4|2/5|1/5|1/5");
  const [dl] = await Promise.all([page.waitForEvent("download"), p.locator("[data-select-study-md]").click()]);
  expect(dl.suggestedFilename()).toBe("selection-study.md");
  const text = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(text).toContain("## Exploratory looks, kept apart");
  expect(text).toContain("| 30 | 7 | 0.81 |");
});

test("the improved rule's estimation curve from budget 250 to 375 on fresh seeds 9843–10842", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const c = p.locator("[data-priorcv] [data-select-impcurve]");
  await c.getByLabel("Improved curve prediction").selectOption("falls");
  await c.getByRole("button", { name: "▶ Estimate the improved rule's share at 5 budgets on 1000 fresh seeds" }).click();
  const r = c.locator('[data-select-curve-result="improved"]');
  await expect(r).toHaveAttribute("data-outcome", "falls", { timeout: 280000 });
  await expect(r).toHaveAttribute("data-rows", "250:62/5|300:54/7|325:57/10|350:57/11|375:51/13");
  await expect(r.locator("[data-curve-row]")).toHaveCount(5);
  await expect(r.locator("[data-impcurve-point]")).toHaveCount(5);
  await expect(r).toContainText("each budget's share is higher");
  await expect(r.locator("[data-select-curve-ff]")).toHaveAttribute("data-swing", "7");
  await expect(r.locator('[data-ff-row="7"]')).toHaveAttribute("data-cells", "3/3|1/6|1/8|2/9|1/10");
});

test("both curves side by side from the records, then the improved rule asked again at 300 with a new budget on seeds 10843–11192", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const both = p.locator("[data-priorcv] [data-select-bothcurves] [data-select-curves-compared]");
  await expect(both).toHaveAttribute("data-select-curves-compared", "250:0.86:0.93:1|300:0.81:0.89:1|325:0.76:0.85:1|350:0.73:0.84:1|375:0.71:0.8:1");
  await expect(both.locator("[data-bothcurves-point]")).toHaveCount(5);
  await expect(both.locator('[data-compared-row="375"]')).toHaveAttribute("data-ff7", "1/5|1/10");
  const b = p.locator("[data-priorcv] [data-select-improved3]");
  await expect(b.locator("[data-select-improved3-plan]")).toHaveAttribute("data-select-improved3-plan", /^350\|0\.025\|10843\|11192\|8\d\./);
  const go = b.getByRole("button", { name: "▶ Run the new try once on 350 fresh seeds (10843–11192)" });
  await expect(go).toBeDisabled();
  await b.getByLabel("New try at 300 prediction").selectOption("clear");
  await go.click();
  const v = b.locator("[data-select-improved3-verdict]");
  await expect(v).toHaveAttribute("data-select-improved3-verdict", "clear", { timeout: 200000 });
  await expect(v).toHaveAttribute("data-only", "18/2");
  await expect(v).toContainText("as you predicted");
  await expect(v).toContainText("still failed by its own rule");
});

test("inside the h_FF = 7 cell of the original curve: the prior picks h_FF greedy on 24 of 130 towers, and the slow ones drive the turn", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const c = p.locator("[data-priorcv] [data-select-cell]");
  await expect(c.getByLabel("Which curve's seeds")).toHaveValue("rule");
  const go = c.getByRole("button", { name: "▶ Look inside the h_FF = 7 cell" });
  await expect(go).toBeDisabled();
  await c.getByLabel("Cell prediction").selectOption("some");
  await go.click();
  const r = c.locator('[data-select-cell-result="rule"]');
  await expect(r).toHaveAttribute("data-outcome", "some", { timeout: 220000 });
  await expect(r).toHaveAttribute("data-picks", "106/24/0");
  await expect(r).toHaveAttribute("data-cell-counts", "9/3|4/4|2/5|1/5|1/5");
  await expect(r).toHaveAttribute("data-prior-bands", "12|11|1");
  await expect(r).toContainText("as you predicted");
  await expect(r.locator("[data-cell-band]")).toHaveCount(3);
});

test("the three-way rule's block: its pilot from both curves' h_FF = 7 cells, a 6,050-seed plan, and a run that waits for a prediction", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const b = page.locator("[data-portfolio] [data-priorcv] [data-select-threeway]");
  const plan = b.locator("[data-select-threeway-plan]");
  await expect(plan).toHaveAttribute("data-select-threeway-plan", /^6050\|0\.025\|11593\|17642\|8\d(\.\d)?$/);
  await expect(plan).toHaveAttribute("data-pilot", "14/3");
  await expect(plan).toContainText("At 250 the same change would lose: 3 against 9");
  const go = b.getByRole("button", { name: "▶ Run try 1 once on 6050 fresh seeds (11593–17642)" });
  await expect(go).toBeDisabled();
  await b.getByLabel("Three-way rule prediction").selectOption("clear");
  await expect(go).toBeEnabled();
});

test("try 2 of the three-way rule and the budget-aware estimate: plans, and runs that wait for a prediction", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const b = page.locator("[data-portfolio] [data-priorcv] [data-select-threeway2]");
  const plan = b.locator("[data-select-threeway-plan]");
  await expect(plan).toHaveAttribute("data-select-threeway-plan", /^4300\|0\.025\|17643\|21942\|80\.4$/);
  await expect(plan).toHaveAttribute("data-pilot", "15/2");
  await expect(plan).toContainText("Try 1 passed at 350 (30 against 6)");
  await expect(plan).toContainText("This spends the sequence.");
  const go = b.getByRole("button", { name: "▶ Run try 2 once on 4300 fresh seeds (17643–21942)" });
  await expect(go).toBeDisabled();
  await b.getByLabel("Three-way rule try 2 prediction").selectOption("clear");
  await expect(go).toBeEnabled();
  const a = page.locator("[data-portfolio] [data-priorcv] [data-select-aware]");
  const est = a.getByRole("button", { name: "▶ Estimate on seeds 21943–23942" });
  await expect(est).toBeDisabled();
  await a.getByLabel("Budget-aware rule prediction").selectOption("more");
  await expect(est).toBeEnabled();
  const c = page.locator("[data-portfolio] [data-priorcv] [data-select-threeway325]");
  await expect(c.locator("[data-select-threeway-plan]")).toHaveAttribute("data-select-threeway-plan", /^8950\|0\.05\|23943\|32892\|80$/);
  await expect(c.locator("[data-select-threeway-plan]")).toHaveAttribute("data-pilot", "11/3");
  const run325 = c.getByRole("button", { name: "▶ Run once on 8950 fresh seeds (23943–32892)" });
  await expect(run325).toBeDisabled();
  await c.getByLabel("Three-way rule at 325 prediction").selectOption("direction");
  await expect(run325).toBeEnabled();
  const z = page.locator("[data-portfolio] [data-priorcv] [data-select-size]");
  const look = z.getByRole("button", { name: "▶ Look on seeds 32893–33892" });
  await expect(look).toBeDisabled();
  await z.getByLabel("Tower-size look prediction").selectOption("larger");
  await expect(look).toBeEnabled();
  const n9 = page.locator("[data-portfolio] [data-priorcv] [data-select-size450]");
  await expect(n9.locator("[data-select-size-plan]")).toHaveAttribute("data-select-size-plan", /^2400\|0\.05\|33893\|36292\|80\.6$/);
  await expect(n9.locator("[data-select-size-plan]")).toHaveAttribute("data-raw", "900");
  const run9 = n9.getByRole("button", { name: "▶ Run once on 2400 fresh seeds (33893–36292)" });
  await expect(run9).toBeDisabled();
  await n9.getByLabel("Nine-block test prediction").selectOption("clear");
  await expect(run9).toBeEnabled();
  const os = page.locator("[data-portfolio] [data-priorcv] [data-select-size-other]");
  await expect(os.getByRole("button", { name: "▶ Look on 10-block towers" })).toBeDisabled();
  await os.getByLabel("Other tower size").selectOption("7");
  await os.getByLabel("Other-size look prediction").selectOption("never");
  await expect(os.getByRole("button", { name: "▶ Look on 7-block towers" })).toBeEnabled();
  const t10 = page.locator("[data-portfolio] [data-priorcv] [data-select-size10]");
  await expect(t10.locator("[data-select-size-plan]")).toHaveAttribute("data-select-size-plan", /^2200\|0\.05\|39293\|41492\|8\d(\.\d)?$/);
  await expect(t10.locator("[data-select-size-plan]")).toHaveAttribute("data-pilot", "15/3");
  const run10 = t10.getByRole("button", { name: "▶ Run once on 2200 fresh seeds (39293–41492)" });
  await expect(run10).toBeDisabled();
  await t10.getByLabel("Ten-block test prediction").selectOption("clear");
  await expect(run10).toBeEnabled();
  const lt = page.locator("[data-portfolio] [data-priorcv] [data-select-lowtail]");
  const runLt = lt.getByRole("button", { name: "▶ Look on seeds 41493–42492" });
  await expect(runLt).toBeDisabled();
  await lt.getByLabel("Low-end pilot prediction").selectOption("every");
  await expect(runLt).toBeEnabled();
  const t7 = page.locator("[data-portfolio] [data-priorcv] [data-select-lowtail7]");
  await expect(t7.locator("[data-select-size-plan]")).toHaveAttribute("data-select-size-plan", /^1450\|0\.05\|42493\|43942\|8\d(\.\d)?$/);
  await expect(t7.locator("[data-select-size-plan]")).toHaveAttribute("data-pilot", "17/2");
  const run7 = t7.getByRole("button", { name: "▶ Run once on 1450 fresh seeds (42493–43942)" });
  await expect(run7).toBeDisabled();
  await t7.getByLabel("Low-end test prediction").selectOption("clear");
  await expect(run7).toBeEnabled();
  const bt = page.locator("[data-portfolio] [data-priorcv] [data-select-bottom]");
  await expect(bt.getByRole("button", { name: "▶ Look on 10-block towers" })).toBeDisabled();
  await bt.getByLabel("Bottom-fifth tower size").selectOption("8");
  await bt.getByLabel("Bottom-fifth prediction").selectOption("loses");
  await expect(bt.getByRole("button", { name: "▶ Look on 8-block towers" })).toBeEnabled();
  const ft = page.locator("[data-portfolio] [data-priorcv] [data-select-fitted]");
  await expect(ft.getByRole("button", { name: "▶ Fit and look on 10-block towers" })).toBeDisabled();
  await ft.getByLabel("Fitted-set tower size").selectOption("9");
  await ft.getByLabel("Fitted-set prediction").selectOption("even");
  await expect(ft.getByRole("button", { name: "▶ Fit and look on 9-block towers" })).toBeEnabled();
  const gr = page.locator("[data-portfolio] [data-priorcv] [data-select-growth]");
  const runGr = gr.getByRole("button", { name: "▶ Fit on 180, 500, 1000 training seeds and look" });
  await expect(runGr).toBeDisabled();
  await gr.getByLabel("Training-size prediction").selectOption("later");
  await expect(runGr).toBeEnabled();
  await expect(gr).toContainText("44943–45442");
  await gr.getByLabel("Rule under the fitted set").selectOption("fixed");
  await expect(gr).toContainText("45443–45942");
  await expect(gr).toContainText("keeping the rule and prior at their tested fit on seeds 1–180");
  const wd = page.locator("[data-portfolio] [data-priorcv] [data-select-window]");
  const runWd = wd.getByRole("button", { name: "▶ Score window 1" });
  await expect(runWd).toBeDisabled();
  await expect(wd).toContainText("45943–46442");
  await wd.getByLabel("Window of fresh towers").selectOption("4");
  await expect(wd).toContainText("47943–48442");
  await wd.getByLabel("Window prediction").selectOption("win");
  await expect(wd.getByRole("button", { name: "▶ Score window 5" })).toBeEnabled();
  const gbd = page.locator("[data-portfolio] [data-priorcv] [data-select-bound]");
  await expect(gbd.getByRole("button", { name: "▶ Find the bound" })).toBeDisabled();
  await gbd.getByLabel("Bound prediction").selectOption("mid");
  await gbd.getByRole("button", { name: "▶ Find the bound" }).click();
  await expect(gbd.locator("[data-gap-bound]")).toHaveAttribute("data-gap-bound", /^0\.14\|/);
  await expect(gbd).toContainText("As you predicted.");
  await gbd.getByLabel("Pattern of gaps").selectOption("trend");
  await expect(gbd.locator("[data-gap-bound]")).toHaveCount(0);
  await gbd.getByLabel("Bound prediction").selectOption("large");
  await gbd.getByRole("button", { name: "▶ Find the bound" }).click();
  await expect(gbd.locator("[data-pattern-bounds]")).toHaveAttribute("data-pattern-bounds", "trend:0.24");
  await expect(gbd).toContainText("as you predicted");
  const pw = page.locator("[data-portfolio] [data-priorcv] [data-select-power]");
  const runPw = pw.getByRole("button", { name: "▶ Simulate 1,000 sets" });
  await expect(runPw).toBeDisabled();
  await pw.getByLabel("True gap between the tests' shares").selectOption("0.2");
  await pw.getByLabel("Power prediction").selectOption("mid");
  await expect(runPw).toBeEnabled();
  const hd = page.locator("[data-portfolio] [data-priorcv] [data-select-hetero]");
  const runHd = hd.getByRole("button", { name: "▶ Test agreement" });
  await expect(runHd).toBeDisabled();
  await hd.getByLabel("Groups to compare").selectOption("planned");
  await hd.getByLabel("Agreement prediction").selectOption("same");
  await runHd.click();
  await expect(hd.locator("[data-hetero-check]")).toHaveAttribute("data-hetero-check", "planned|0.689|same");
  await expect(hd).toContainText("as you predicted");
  await hd.getByLabel("Groups to compare").selectOption("own300");
  await expect(hd.locator("[data-hetero-check]")).toHaveCount(0);
  await runHd.click();
  await expect(hd.locator("[data-hetero-check]")).toHaveAttribute("data-hetero-check", "own300|0.04|differ");
  const od = page.locator("[data-portfolio] [data-priorcv] [data-select-order]");
  const runOd = od.getByRole("button", { name: "▶ Replay in seed order" });
  await expect(runOd).toBeDisabled();
  await expect(od).toContainText("39293–41492");
  await od.getByLabel("Planned test to replay").selectOption("lowtail7");
  await expect(od).toContainText("42493–43942");
  await od.getByLabel("Seed-order prediction").selectOption("none");
  await expect(runOd).toBeEnabled();
  const dl = page.locator("[data-portfolio] [data-priorcv] [data-select-defer]");
  const runDl = dl.getByRole("button", { name: "▶ Look on seeds 36293–37292" });
  await expect(runDl).toBeDisabled();
  await dl.getByLabel("Wider deferral prediction").selectOption("wide");
  await expect(runDl).toBeEnabled();
});

test("the study walkthrough: the story links to it, and it lays out ten decisions with every planned test and a Markdown download", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.locator("[data-select-story-study]").click();
  await expect(page).toHaveURL(/\/meta-reasoning\/study$/);
  const s = page.locator("[data-study-page]");
  await expect(s).toHaveAttribute("data-study-page", "10|17|14");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How the selection study was run");
  await expect(s.locator("[data-study-decision]")).toHaveCount(10);
  await expect(s.locator('[data-study-row="size10"]')).toHaveAttribute("data-counts", "25/6");
  await expect(s.locator('[data-study-row="lowtail7"]')).toHaveAttribute("data-counts", "15/3");
  await expect(s.locator('[data-study-row="size450"]')).toHaveAttribute("data-counts", "33/6");
  await expect(s.locator('[data-study-row="threeway325"]')).toHaveAttribute("data-counts", "31/12");
  await expect(s.locator("[data-alpha-chart]")).toHaveAttribute("data-alpha-chart", "11|55");
  await expect(s.locator("[data-alpha-group]")).toHaveCount(11);
  await expect(s.locator('[data-alpha-seg="improved2:0.025:fail"]')).toContainText("✗ 2.5%");
  await expect(s.locator("[data-size-byff]")).toHaveAttribute("data-size-byff", "12|16|24|28|38|44");
  await expect(s.locator('[data-size-byff-row="8"] td').nth(5)).toHaveText("6/13");
  await expect(s.locator("[data-select-defer-result]")).toHaveAttribute("data-defer-counts", "10/5|9/4|10/4");
  await expect(s.locator("[data-select-defer-result]")).toHaveAttribute("data-defer-n", "11600|11150|7950");
  await expect(s.locator("[data-sizes-compared]")).toHaveAttribute("data-sizes-compared", "7:never|9:larger|10:larger");
  await expect(s.locator('[data-sizes-row="450"] td').nth(3)).toHaveText("16/5");
  await expect(s.locator("[data-next-test]")).toHaveCount(7);
  await expect(s.locator("[data-ff-position]")).toHaveAttribute("data-ff-position", "7:33.3|8:18.6|9:8.8|10:4.4");
  await expect(s.locator("[data-select-lowtail-result]")).toHaveAttribute("data-lowtail-counts", "19/6|17/2|16/2|13/2|9/1|8/1");
  await expect(s.locator("[data-next-test]").first()).toHaveAttribute("data-next-test", "lowtail-300");
  await expect(s.locator('[data-defer-kind="bottom"]')).toHaveAttribute("data-bottom-share", "7:0/0|8:0/26|9:9/12|10:21/6");
  await expect(s.locator('[data-defer-kind="fitted"]')).toHaveAttribute("data-bottom-share", "7:1/0|8:1/1|9:0/0|10:7/3");
  await expect(s.locator("[data-lowtail-split]")).toHaveAttribute("data-narrow", "4|0|no");
  await expect(s.locator('[data-lowtail-split-row="6"] td').nth(3)).toHaveText("13/2");
  await expect(s.locator('[data-defer-kind="bottom"] [data-bottom-row="8-bottom"] td').nth(4)).toHaveText("0 / 26");
  await expect(s.locator("[data-growth]").first()).toHaveAttribute("data-growth-300", "2/6|3/4|2/13");
  await expect(s.locator("[data-growth]").first()).toHaveAttribute("data-growth-verdict", "never");
  await expect(s.locator('[data-growth-row="500-fitted"]').first()).toContainText("always gc");
  await expect(s.locator("[data-study-fixed] [data-growth]")).toHaveAttribute("data-growth-verdict", "mixed");
  await expect(s.locator("[data-study-fixed] [data-growth]")).toHaveAttribute("data-growth", "180:6–8|500:4, 7–8|1000:4–7");
  await expect(s.locator("[data-study-ledger] [data-seed-ledger]")).toHaveAttribute("data-seed-ledger", "33|0");
  await expect(s.locator("[data-study-ledger] [data-ledger-verdict]")).toHaveAttribute("data-ledger-verdict", "fresh");
  await expect(s.locator("[data-lowend-split]")).toHaveAttribute("data-lowend-n", "14600|no");
  await expect(s.locator("[data-windows]")).toHaveAttribute("data-windows-pooled", "19/19,28/10,36/8|36/65,61/53,75/38");
  await expect(s.locator("[data-study-toc]")).toHaveAttribute("data-study-toc", "18");
  await expect(s.locator("[data-study-glossary]")).toHaveAttribute("data-study-glossary", "9");
  await s.locator('[data-glossary-term="runs"]').getByRole("link", { name: "Wins and losses in seed order" }).click();
  await expect(page.locator("#runs")).toBeInViewport();
  await expect(s.locator("[data-window-hetero]")).toHaveAttribute("data-window-hetero-held", "0");
  await expect(s.locator("[data-planned-agree]")).toHaveAttribute("data-planned-agree", "3.15|0.69");
  await expect(s.locator("[data-agree-power]")).toHaveAttribute("data-agree-power", "0:45/1000|0.1:193/1000|0.2:736/1000|0.3:996/1000");
  await expect(s.locator("[data-gap-bound]")).toHaveAttribute("data-gap-bound", /^0\.14\|/);
  await expect(s.locator("[data-pattern-bounds]")).toHaveAttribute("data-pattern-bounds", "split:0.14|oneOff:0.26|trend:0.24");
  await expect(s.locator("[data-window-intervals]")).toHaveAttribute("data-window-intervals", "own300:half|own400:above|own500:above|fitted300:below|fitted400:half|fitted500:above");
  await s.locator("[data-study-toc]").getByRole("link", { name: "Seed ledger" }).click();
  await expect(page).toHaveURL(/#ledger$/);
  await expect(page.locator("#ledger")).toBeInViewport();
  await expect(s.locator("[data-study-ledger] [data-runs]")).toHaveAttribute("data-runs-verdict", "none");
  await expect(s.locator('[data-runs-row="threeway325"] td').nth(2)).toContainText("21");
  await s.locator("[data-study-ledger] summary").click();
  await expect(s.locator('[data-ledger-row="size10"] td').first()).toHaveText("39293–41492");
  await expect(s.locator("[data-study-sizes] [data-sizes-summary]")).toHaveAttribute("data-sizes-summary", "7:15/3|8:31/12,30/6,19/3|9:33/6|10:25/6");
  await expect(s.locator("[data-study-sizes] [data-sizes-summary]")).toHaveAttribute("data-summary-worse", "3|3");
  const [md] = await Promise.all([page.waitForEvent("download"), s.locator("[data-study-md]").click()]);
  expect(md.suggestedFilename()).toBe("selection-study.md");
  const mdText = await (await md.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(mdText).toContain("## 7. One rule for every budget, and its gap at 325");
  await expect(s.locator('[data-study-row="improved2"]')).toHaveAttribute("data-verdict", "fails");
  await expect(s.locator('[data-study-row="threeway2"]')).toHaveAttribute("data-counts", "19/3");
  await expect(s.locator('[data-aware-row="350"]')).toHaveAttribute("data-counts", "107/7|109/19|12/2");
  await s.getByRole("link", { name: "← Rerun any of these in the Meta-Reasoning Lab" }).click();
  await expect(page).toHaveURL(/\/meta-reasoning#experiment$/);
});

test("try 2 of the second budget: the improved rule at budget 350 on seeds 11193–11592", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const b = p.locator("[data-priorcv] [data-select-improved4]");
  await expect(b.locator("[data-select-improved4-plan]")).toHaveAttribute("data-select-improved4-plan", /^400\|0\.025\|11193\|11592\|8\d(\.\d)?$/);
  await b.getByLabel("Try at 350 prediction").selectOption("clear");
  await b.getByRole("button", { name: "▶ Run try 2 once on 400 fresh seeds (11193–11592)" }).click();
  const v = b.locator("[data-select-improved4-verdict]");
  await expect(v).toHaveAttribute("data-select-improved4-verdict", "clear", { timeout: 200000 });
  await expect(v).toHaveAttribute("data-only", "18/2");
  await expect(v).toHaveAttribute("data-holm", "0.0008|0.0008");
  await expect(v).toContainText("as you predicted");
});

test("the improved rule: its pilot against the prior on try 3's seeds, then try 1 of a new budget on seeds 7313–7572", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const b = p.locator("[data-priorcv] [data-select-improved]");
  await expect(b.locator("[data-select-improved-plan]")).toHaveAttribute("data-select-improved-plan", /^260\|0\.025\|7313\|7572\|8\d\./);
  await b.getByRole("button", { name: "▶ Pilot the improved rule against the prior on seeds 5193–6312 (exploratory)" }).click();
  await expect(b.locator("[data-select-improved-pilot]")).toHaveAttribute("data-select-improved-pilot", "67/6", { timeout: 180000 });
  await b.getByLabel("Improved rule prediction").selectOption("clear");
  await b.getByRole("button", { name: "▶ Run try 1 once on 260 fresh seeds (7313–7572)" }).click();
  const v = b.locator("[data-select-improved-verdict]");
  await expect(v).toHaveAttribute("data-select-improved-verdict", "clear", { timeout: 100000 });
  await expect(v).toHaveAttribute("data-only", "18/0");
  await expect(v).toContainText("as you predicted");
});

test("the improved rule's try 2 at budget 300: its pilot on the curve's seeds, then one run on seeds 7573–7842 that misses its share", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const b = p.locator("[data-priorcv] [data-select-improved2]");
  await expect(b.locator("[data-select-improved2-plan]")).toHaveAttribute("data-select-improved2-plan", /^270\|0\.025\|7573\|7842\|8\d\./);
  await b.getByRole("button", { name: "▶ Pilot the improved rule at 300 on seeds 6313–7312 (exploratory)" }).click();
  await expect(b.locator("[data-select-improved2-pilot]")).toHaveAttribute("data-select-improved2-pilot", "56/4", { timeout: 180000 });
  await b.getByLabel("Improved rule try 2 prediction").selectOption("direction");
  await b.getByRole("button", { name: "▶ Run try 2 once on 270 fresh seeds (7573–7842)" }).click();
  const v = b.locator("[data-select-improved2-verdict]");
  await expect(v).toHaveAttribute("data-select-improved2-verdict", "direction", { timeout: 100000 });
  await expect(v).toHaveAttribute("data-only", "11/3");
  await expect(v).toHaveAttribute("data-holm", "0|0.0574");
  await expect(v).toContainText("as you predicted");
});

test("the improved rule's share at 250 estimated on 2,000 fresh seeds", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const b = p.locator("[data-priorcv] [data-select-estimate]");
  await b.getByLabel("Estimate prediction").selectOption("high");
  await b.getByRole("button", { name: "▶ Estimate the share on 2000 fresh seeds" }).click();
  const r = b.locator("[data-select-estimate-result]");
  await expect(r).toHaveAttribute("data-outcome", "high", { timeout: 280000 });
  await expect(r).toHaveAttribute("data-only", "108/8");
  await expect(r).toHaveAttribute("data-ci", "0.931|0.87|0.965");
  await expect(r).toContainText("as you predicted");
});

test("the study summary in Chinese downloads with Chinese headings and saves into the notebook", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  const btn = page.locator("[data-select-study-md]");
  await expect(btn).toHaveAttribute("data-lang", "zh");
  const [dl] = await Promise.all([page.waitForEvent("download"), btn.click()]);
  expect(dl.suggestedFilename()).toBe("selection-study.zh.md");
  const text = await (await dl.createReadStream()).toArray().then((x) => Buffer.concat(x).toString("utf8"));
  expect(text).toContain("# 选择研究");
  expect(text).toContain("## 探索性观察，单独列出");
  await page.locator("[data-select-study-block]").getByRole("button", { name: "✎ 把摘要保存到笔记本" }).click();
  await page.goto("/notebook");
  await expect(page.getByText("选择研究摘要").first()).toBeVisible();
});

test("the early-stopping estimate checked at nine true shares", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const c = page.locator("[data-portfolio] [data-priorcv] [data-select-coverage]");
  await c.getByLabel("Coverage prediction").selectOption("mostly");
  await c.getByRole("button", { name: "▶ Check the estimate at nine true shares (2,000 runs each)" }).click();
  const r = c.locator("[data-select-coverage-result]");
  await expect(r).toHaveAttribute("data-outcome", "mostly");
  await expect(r).toHaveAttribute("data-select-coverage-result", /^0\.5:45\.9:73\.6:98\.1\|/);
  await expect(r.locator("[data-coverage-row]")).toHaveCount(9);
  await expect(r).toContainText("as you predicted");
  await expect(r.locator("[data-seqcoverage-point]")).toHaveCount(9);
});

test("the rule's whole story lists every test in order and links each to its block", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const st = page.locator("[data-portfolio] [data-priorcv] [data-select-story]");
  const steps = st.locator("[data-select-story-step]");
  await expect(steps).toHaveCount(23);
  await expect(steps.nth(22)).toHaveAttribute("data-numbers", "15 / 3 · p = 0.008");
  await expect(steps.nth(20)).toHaveAttribute("data-numbers", "33 / 6 · p < 0.001");
  await expect(steps.nth(21)).toHaveAttribute("data-numbers", "25 / 6 · p < 0.001");
  await expect(steps.nth(19)).toHaveAttribute("data-numbers", "31 / 12 · p = 0.005");
  await expect(steps.nth(18)).toHaveAttribute("data-numbers", "19 / 3 · p < 0.001");
  await expect(steps.nth(17)).toHaveAttribute("data-numbers", "30 / 6 · p < 0.001");
  await expect(steps.nth(16)).toHaveAttribute("data-numbers", "18 / 2 · p < 0.001");
  await expect(steps.nth(15)).toHaveAttribute("data-numbers", "18 / 2 · p < 0.001");
  await expect(steps.nth(14)).toHaveAttribute("data-numbers", "11 / 3 · p = 0.057");
  await expect(steps.nth(13)).toHaveAttribute("data-numbers", "18 / 0 · p < 0.001");
  await expect(steps.nth(12)).toHaveAttribute("data-numbers", "30 / 7 · p < 0.001");
  await expect(steps.nth(11)).toHaveAttribute("data-numbers", "85 / 32 · p < 0.001");
  await expect(steps.nth(10)).toHaveAttribute("data-numbers", "48 / 21 · p = 0.002");
  await expect(steps.nth(6)).toHaveAttribute("data-numbers", "16 / 6 · p = 0.052");
  await expect(steps.nth(8)).toHaveAttribute("data-numbers", "8 / 0 · 0.92 (0.63–1)");
  await expect(steps.nth(9)).toHaveAttribute("data-numbers", "10.9%");
  await st.getByRole("button", { name: "go to block: step 7" }).click();
  await expect(page.locator("[data-select-replication]").first()).toBeInViewport();
  await st.getByRole("button", { name: "go to block: step 10" }).click();
  await expect(page.locator("[data-select-sequence]").first()).toBeInViewport();
});

test("a locked pre-registration travels in a share link and is shown in the shared preview", async ({ page, browser }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("Luby x 16 with phase saving reads fewer literals on the robot.");
  await pr.getByLabel("Test and outcome measure").fill("95% interval of the geometric-mean ratio on instances 61 onwards.");
  await pr.getByLabel("Power calculation").selectOption("ratio");
  await pr.getByLabel("Pilot mean log ratio").fill("-0.0953");
  await pr.getByLabel("Pilot SD").fill("0.169");
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("80% power needs 25 instances");
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await pr.getByLabel("Decision rule").fill("Support if the interval lies below 1.");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  const report = pr.locator("[data-prereg-report]");
  await expect(report.getByLabel("Outcome kind")).toHaveValue("ratio");
  await report.getByLabel("Outcome ratio").fill("0.928");
  await report.getByLabel("Outcome lo").fill("0.88");
  await report.getByLabel("Outcome hi").fill("0.97");
  await expect(report).toHaveAttribute("data-prereg-report", "support");
  await report.getByRole("button", { name: "↓ Write the report into Results" }).click();
  await expect(page.getByRole("textbox", { name: "Results", exact: true })).toHaveValue(/Outcome: supports the hypothesis/);
  await page.getByRole("button", { name: "⧉ Share link" }).click();
  const url = await page.getByLabel("Share link").inputValue();
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(url);
  const shared = p2.locator("[data-shared-prereg]");
  await expect(shared).toHaveAttribute("data-shared-prereg", "locked");
  await expect(shared).toContainText("Planned: 95% interval of the geometric-mean ratio on 25 instances");
  await expect(shared).toContainText("Outcome: supports the hypothesis");
  await other.close();
});

test("a registered report filled from the planning lab's saved powered test, and a sequential plan that stopped late", async ({ page }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("The per-family pick reads fewer literals on the robot with 4 balls.");
  await pr.getByLabel("Test and outcome measure").fill("95% interval of the geometric-mean ratio, instances from 61.");
  await pr.getByLabel("Power calculation").selectOption("ratio");
  await pr.getByLabel("Pilot mean log ratio").fill("-0.0953");
  await pr.getByLabel("Pilot SD").fill("0.169");
  await pr.getByRole("button", { name: "Compute" }).click();
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await pr.getByLabel("Decision rule").fill("Support if the interval lies below 1.");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(pr.locator("[data-report-sources]")).toHaveCount(0);

  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const pp = page.locator("[data-planpowered]");
  await pp.getByLabel("Planning power prediction").selectOption("few");
  await pp.getByLabel("Planning powered test prediction").selectOption("holds");
  await pp.getByRole("button", { name: "▶ Pilot, power analysis, then one test on the robot with 4 balls" }).click();
  await pp.getByRole("button", { name: "✎ Save the outcome to the notebook" }).click({ timeout: 60000 });

  await page.goto("/notebook");
  await page.getByRole("button", { name: /^The per-family pick|^Pre-registered experiment/ }).first().click();
  const report = page.locator("[data-prereg-report]");
  await report.getByLabel("Saved experiment for the outcome").selectOption({ label: "Powered CDCL pick test · robot-4, instances 61–85" });
  await report.getByRole("button", { name: "↓ Fill" }).click();
  await expect(report).toHaveAttribute("data-prereg-report", "support");
  await expect(report.getByLabel("Outcome hi")).toHaveValue("0.9722");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");

  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const sq = page.locator("[data-prereg]");
  await sq.getByLabel("Hypothesis to test").fill("The rule wins more disagreements than it loses.");
  await sq.getByLabel("Test and outcome measure").fill("SPRT on disagreements.");
  await sq.getByLabel("Power calculation").selectOption("sprt");
  await sq.getByRole("button", { name: "Compute" }).click();
  await expect(sq.locator("[data-prereg-plan]")).toContainText("stop for an effect at 2.773");
  await sq.getByRole("button", { name: "↓ Use this size" }).click();
  await sq.getByLabel("Decision rule").fill("Stop at the first bound crossed.");
  await sq.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  const r2 = sq.locator("[data-prereg-report]");
  await expect(r2.getByLabel("Outcome kind")).toHaveValue("sprt");
  await r2.getByLabel("Outcome looks").fill("0 + + 0 + + + + +");
  await expect(r2).toHaveAttribute("data-prereg-report", "support");
  await expect(r2.locator("[data-report-size]")).toHaveAttribute("data-report-size", "false");
  await expect(r2.locator("[data-report-size]")).toContainText("the plan said 8");
});

test("margins and planned power: equivalence out of reach at the robot's pilot, non-inferiority sized and reported with its power", async ({ page }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  await page.getByLabel("Experiment name").fill("Non-inferiority test");
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("The pick costs at most 10% more than the default.");
  await pr.getByLabel("Test and outcome measure").fill("95% interval of the geometric-mean ratio.");
  await pr.getByLabel("Power calculation").selectOption("ratio");
  await pr.getByLabel("Pilot mean log ratio").fill("-0.095");
  await pr.getByLabel("Pilot SD").fill("0.169");
  await pr.getByLabel("Margin", { exact: true }).selectOption("equivalence");
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("more than 400 instances");
  await pr.getByLabel("Margin", { exact: true }).selectOption("noninferiority");
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("needs 10 instances");
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  const structured = pr.locator("[data-prereg-structured]");
  await expect(structured).toHaveAttribute("data-prereg-structured", "ratio|10");
  await expect(structured).toContainText("non-inferiority margin 10%");
  const power = Number(await structured.getAttribute("data-planned-power"));
  expect(power).toBeGreaterThanOrEqual(80);
  await pr.getByLabel("Decision rule").fill("Non-inferior if the interval's top stays below 1.1.");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  const report = pr.locator("[data-prereg-report]");
  await report.getByLabel("Outcome ratio").fill("0.99");
  await report.getByLabel("Outcome lo").fill("0.92");
  await report.getByLabel("Outcome hi").fill("1.06");
  await expect(report).toHaveAttribute("data-prereg-report", "non-inferior");
  await expect(report.locator("[data-report-margin]")).toHaveAttribute("data-report-margin", "true");
  await expect(report.locator("[data-report-power]")).toHaveAttribute("data-report-power", `${power}|${power}`);
  await report.getByLabel("Outcome n").fill("6");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "false");
  await expect(report.locator("[data-report-power]")).toContainText("at the 6 instances used");
  await report.getByLabel("Outcome hi").fill("1.15");
  await expect(report).toHaveAttribute("data-prereg-report", "inconclusive");
  await expect(report.locator("[data-report-margin]")).toHaveAttribute("data-report-margin", "false");
  await expect(report.locator("[data-report-sensitivity]")).toHaveAttribute("data-report-sensitivity", "limits");
  await expect(report.locator("[data-report-sensitivity]")).toContainText("does not rule out a smaller effect");
  const row = page.locator('[data-report-row="Non-inferiority test"]');
  await expect(row.locator("[data-report-planned-power]")).toHaveAttribute("data-report-planned-power", String(power));
  await expect(row.locator("[data-report-planned-power]")).toContainText("→");
  await expect(row.locator("[data-report-detects]")).toHaveAttribute("data-report-detects", /^≤ ×0\.\d{3}$/);
});

test("a re-estimated plan: the calculator adds the interim rule, and the report checks the size the interim SD called for", async ({ page }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  await page.getByLabel("Experiment name").fill("Re-estimated test");
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("The pick costs at most 10% more on the towers.");
  await pr.getByLabel("Test and outcome measure").fill("95% interval of the geometric-mean ratio.");
  await pr.getByLabel("Power calculation").selectOption("ratio");
  await pr.getByLabel("Pilot mean log ratio").fill("0.034");
  await pr.getByLabel("Pilot SD").fill("0.166");
  await pr.getByLabel("Margin", { exact: true }).selectOption("noninferiority");
  await pr.getByLabel("re-estimate the SD halfway").check();
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("needs 58 instances");
  await expect(pr.locator("[data-prereg-plan]")).toContainText("Re-estimation: after 29 instances");
  // achieved power: the same sizing from fresh 30-instance pilots, with the pilot taken as the truth
  await expect(pr.locator("[data-prereg-achieved]")).toHaveAttribute("data-prereg-achieved", "65.2|87.9");
  await expect(pr.locator("[data-prereg-achieved]")).toContainText("passed in 65% of 2,000 studies (67% with re-estimation)");
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await expect(pr.locator("[data-prereg-structured]")).toContainText("Re-estimation: after 29 instances");
  // the stored plan keeps its pilot size, so its line repeats the achieved power, re-estimation included
  await expect(pr.locator("[data-locked-achieved]")).toHaveAttribute("data-locked-achieved", "65.2|87.9");
  await expect(pr.locator("[data-locked-achieved]")).toContainText("(67% with re-estimation)");
  await pr.getByLabel("Decision rule").fill("Non-inferior if the interval's top stays below 1.1.");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  const report = pr.locator("[data-prereg-report]");
  await report.getByLabel("Outcome ratio").fill("1.0");
  await report.getByLabel("Outcome lo").fill("0.95");
  await report.getByLabel("Outcome hi").fill("1.04");
  await report.getByLabel("Outcome n").fill("200");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "null");
  await expect(report.locator("[data-report-size]")).toContainText("no interim SD was recorded");
  await report.getByLabel("Outcome interim SD").fill("0.34");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "false");
  await expect(report.locator("[data-report-size]")).toContainText("only 200 of the 242 instances");
  await report.getByLabel("Outcome n").fill("242");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");
  await expect(report).toHaveAttribute("data-prereg-report", "non-inferior");
});

test("achieved power for sign and sequential plans: the calculator, the locked plan, the report and the Markdown export", async ({ page }) => {
  await page.goto("/notebook");
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  await page.getByLabel("Experiment name").fill("Achieved sign test");
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("The rule solves more.");
  await pr.getByLabel("Test and outcome measure").fill("Paired sign test.");
  // the default pilot: 6 wins and 1 loss in 180
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-achieved]")).toHaveAttribute("data-prereg-achieved", "60.8|90.9");
  await expect(pr.locator("[data-prereg-achieved]")).toContainText("if the pilot's win and loss rates were the truth");
  await expect(pr.locator("[data-prereg-achieved]")).toContainText("passed in 61% of 1,000 studies");
  // which planned power achieves 80%? none for this pilot, run in the background worker
  await pr.getByRole("button", { name: "▶ Which planned power achieves 80%?" }).click();
  const search = pr.locator("[data-target-search]");
  await expect(search).toHaveAttribute("data-target-search", "60.8|65.7|70.9|74.7", { timeout: 30000 });
  await expect(search).toHaveAttribute("data-target-first", "none");
  await expect(pr.locator("[data-achieved-curve-block]")).toHaveAttribute("data-achieved-worker", "1");
  await expect(search.locator('[data-target-row="0.9"]')).toContainText("530");
  await expect(search.locator("[data-target-summary]")).toContainText("show no edge and plan no test");
  // planning for 90% records the target and sizes for it
  await pr.getByLabel("Planned power").selectOption("0.9");
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("90% power needs 530 instances");
  await expect(pr.locator("[data-prereg-achieved]")).toHaveAttribute("data-prereg-achieved", "70.9|91.4");
  await pr.getByLabel("Planned power").selectOption("0.8");
  await pr.getByRole("button", { name: "Compute" }).click();
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await pr.getByLabel("Decision rule").fill("p < 0.05 with more wins.");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(pr.locator("[data-locked-achieved]")).toHaveAttribute("data-locked-achieved", "60.8|90.9");
  const n = (await pr.locator("[data-prereg-structured]").getAttribute("data-prereg-structured"))!.split("|")[1];
  const report = pr.locator("[data-prereg-report]");
  await report.getByLabel("Outcome wins").fill("14");
  await report.getByLabel("Outcome losses").fill("3");
  await report.getByLabel("Outcome n").fill(n);
  await expect(report.locator("[data-report-power]")).toContainText("Achieved power, counting the pilot's own noise (fresh 180-instance pilots): 61%.");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "⤓ Markdown", exact: true }).click();
  const md = readFileSync((await (await dl).path())!, "utf8");
  expect(md).toContain("achieved power 61% from fresh 180-instance pilots (simulated)");
  // a sequential plan: exact over every possible pilot of 30 decisive instances
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  const pr2 = page.locator("[data-prereg]");
  await pr2.getByLabel("Power calculation").selectOption("sprt");
  await pr2.getByLabel("Planned win share").fill("0.6");
  await pr2.getByLabel("Most instances").fill("200");
  await expect(pr2.getByLabel("Pilot decisive instances")).toHaveValue("30");
  await pr2.getByRole("button", { name: "Compute" }).click();
  await expect(pr2.locator("[data-prereg-achieved]")).toHaveAttribute("data-prereg-achieved", "43.9|82.5");
  await expect(pr2.locator("[data-prereg-achieved]")).toContainText("stops for an effect 44% of the time");
  // achieved power at pilots of 30 to 1,440: the cap keeps every pilot size below 80%
  await pr2.getByRole("button", { name: "▶ Achieved power at pilots of 30 to 1,440" }).click();
  const curve = pr2.locator("[data-achieved-curve]");
  await expect(curve).toHaveAttribute("data-achieved-curve", "43.9|52.9|57.9|65.4|69.9|72|72.9");
  await expect(curve).toHaveAttribute("data-achieved-first", "none");
  await expect(curve.locator("[data-achieved-summary]")).toContainText("No pilot size can reach 80%: even a pilot that measured the truth exactly plans a test with 74% power");
  await expect(curve.locator("[data-achieved-table] tbody tr")).toHaveCount(7);
  // the chart opens under the pointer that clicked the button, so move it away before reading the keyboard tooltip
  await page.mouse.move(0, 0);
  await curve.locator('[data-achieved-point="6"]').focus();
  await expect(curve.locator('[data-achieved-tip="6"]')).toContainText("Pilot of 1440 decisive instances: achieved power 72.9%");
  await pr2.getByLabel("Pilot decisive instances").fill("90");
  await pr2.getByRole("button", { name: "Compute" }).click();
  await expect(pr2.locator("[data-prereg-achieved]")).toHaveAttribute("data-prereg-achieved", /^57\.9\|/);
  // a new plan clears the old curve
  await expect(pr2.locator("[data-achieved-curve]")).toHaveCount(0);
  // a sequential plan sized for 90% power sets β = 0.1, and the reports panel names the target
  await pr2.getByLabel("Planned power").selectOption("0.9");
  await pr2.getByRole("button", { name: "Compute" }).click();
  await expect(pr2.locator("[data-prereg-plan]")).toContainText("β = 0.1");
  await pr2.getByRole("button", { name: "↓ Use this size" }).click();
  await page.getByRole("button", { name: "+ New entry" }).click();
  await expect(page.locator("[data-reports-panel] [data-report-sized-for]")).toHaveAttribute("data-report-sized-for", "90");
  await expect(page.locator("[data-reports-panel] [data-report-sized-for]")).toContainText("(sized for 90%)");
});

test("the meta lab's powered design: achieved power from a fresh 180-seed pilot is about 61%, not the planned 81%", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const a = p.locator("[data-priorcv] [data-select-achieved]");
  const run = a.getByRole("button", { name: "▶ Simulate 1,000 pilots and tests" });
  await expect(run).toBeDisabled();
  await a.getByLabel("Achieved power prediction").selectOption("80");
  await run.click();
  const r = a.locator("[data-select-achieved-result]");
  await expect(r).toHaveAttribute("data-select-achieved-result", "60.8|90.9");
  await expect(r).toContainText("passed in 60.8% of 1,000 studies");
  await expect(r).toContainText("not what you predicted");
  // a replication planned from both pre-registered tests, in the background worker
  const rp = p.locator("[data-priorcv] [data-select-replan]");
  await rp.getByLabel("Replication size prediction").selectOption("more");
  const plan = rp.getByRole("button", { name: "▶ Plan the replication at 80%, 85%, 90% and 95% power" });
  // a running job can be cancelled: its worker is stopped and nothing is shown
  await plan.click();
  await rp.getByRole("button", { name: "■ Cancel" }).click();
  await expect(plan).toBeEnabled();
  await expect(rp.locator("[data-select-replan-result]")).toHaveCount(0);
  await plan.click();
  const res = rp.locator("[data-select-replan-result]");
  await expect(res).toHaveAttribute("data-select-replan-result", "470:73.9|520:78|600:83.9|720:88.5", { timeout: 60000 });
  await expect(res).toHaveAttribute("data-first", "0.9");
  await expect(res).toContainText("as you predicted");
  await expect(res).toContainText("winner's curse");
  // the first plan that achieves 80% can be saved as a ready-to-lock pre-registration
  await expect(res.locator("[data-select-replan-save]")).toHaveAttribute("data-select-replan-save", "600|90");
  await res.getByRole("button", { name: "✎ Save the 600-seed replication as a ready-to-lock pre-registration" }).click();
  // the guard: the same sizes judged under each piece of evidence and under a shrunken pool
  const g = p.locator("[data-priorcv] [data-select-guard]");
  await g.getByLabel("Winner's curse prediction").selectOption("low");
  await g.getByRole("button", { name: "▶ Judge 470 and 600 seeds under each piece of evidence" }).click();
  const gr = g.locator("[data-select-guard-result]");
  await expect(gr).toHaveAttribute("data-select-guard-result", "pool:470:81:90.4|prereg:420:86.2:93.9|powered:490:78.6:88.5|shrunk:850:51.3:63.2");
  await expect(gr).toContainText("not what you predicted");
  await expect(gr).toContainText("the shrinkage strength is a choice, not a finding");
  // with no shrinkage the shrunken row is the pool itself; the chart sweeps every strength
  await g.getByLabel("Shrinkage strength a").fill("0");
  await expect(g.locator("[data-select-guard-result]")).toHaveAttribute("data-select-guard-result", /\|shrunk:470:81:90\.4$/);
  await expect(g.locator("[data-shrink-point]")).toHaveCount(8);
  await page.mouse.move(0, 0);
  await g.locator('[data-shrink-point="3"]').focus();
  await expect(g.locator('[data-shrink-tip="3"]')).toContainText("a = 4: rescue share 0.75; power 51.3% at 470 seeds and 63.2% at 600; 80% needs 850 seeds");
  // the same sweep in seeds: from 470 with no shrinkage to 2,540 at a = 16
  await expect(g.locator("[data-shrinkneed-point]")).toHaveCount(8);
  await expect(g.locator("[data-shrinkneed-chart]")).toHaveAttribute("aria-label", /470, 550, 650, 850, 1060, 1300, 1870, 2540/);
  await g.locator('[data-shrinkneed-point="3"]').focus();
  await expect(g.locator('[data-shrinkneed-tip="3"]')).toContainText("a = 4: rescue share 0.75; 80% power needs 850 seeds, 1.4× the 600 planned");
  // the saved replication plan opens in the notebook, filled in and ready to lock
  await page.goto("/notebook");
  await page.getByRole("button", { name: /^Replication plan · powered selection test, 600 seeds Meta/ }).click();
  const pr = page.locator("[data-prereg]");
  await expect(pr).toHaveAttribute("data-prereg", "draft");
  await expect(pr.locator("[data-prereg-structured]")).toHaveAttribute("data-prereg-structured", "sign|600");
  await expect(pr.locator("[data-prereg-structured]")).toContainText("Sized for 90% power.");
  await expect(pr.getByRole("button", { name: "🔒 Lock the pre-registration" })).toBeEnabled();
});

test("the saved replication runs once on seeds 781–1380, misses p < 0.05, and fills its locked registered report as inconclusive", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  let p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const rp = p.locator("[data-priorcv] [data-select-replan]");
  await rp.getByLabel("Replication size prediction").selectOption("more");
  await rp.getByRole("button", { name: "▶ Plan the replication at 80%, 85%, 90% and 95% power" }).click();
  await rp.getByRole("button", { name: "✎ Save the 600-seed replication as a ready-to-lock pre-registration" }).click({ timeout: 60000 });
  // lock the plan before the replication runs
  await page.goto("/notebook");
  await page.getByRole("button", { name: /^Replication plan · powered selection test, 600 seeds Meta/ }).click();
  await page.locator("[data-prereg]").getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(page.locator("[data-prereg]")).toHaveAttribute("data-prereg", "locked");

  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const rr = p.locator("[data-priorcv] [data-select-replication]");
  const run = rr.getByRole("button", { name: "▶ Run the replication once on 600 fresh seeds (781–1380)" });
  await expect(run).toBeDisabled();
  await rr.getByLabel("Replication prediction").selectOption("clear");
  await run.click();
  const v = rr.locator("[data-select-replication-verdict]");
  await expect(v).toHaveAttribute("data-select-replication-verdict", "direction", { timeout: 240000 });
  await expect(v).toHaveAttribute("data-only", "16/6");
  await expect(v).toHaveAttribute("data-p", "0.0525");
  await expect(v).toContainText("not what you predicted");
  await expect(v).toContainText("the replication failed");
  await expect(rr.locator("[data-select-replication-share]")).toHaveAttribute("data-select-replication-share", "0.727|0.833|6");
  await expect(rr.locator("[data-select-replication-share]")).toContainText("cannot turn the failed replication into a success");
  await rr.getByRole("button", { name: "✎ Save the replication's outcome to the notebook (it can fill the registered report)" }).click();
  // the next replication: a fixed test from all three tests shrunk (a = 4) against a capped sequential one
  const nx = p.locator("[data-priorcv] [data-select-next]");
  await nx.getByLabel("Next replication prediction").selectOption("half");
  await nx.getByRole("button", { name: "▶ Compare a fixed and a sequential replication" }).click();
  const nres = nx.locator("[data-select-next-result]");
  await expect(nres).toHaveAttribute("data-select-next-result", "950|37|shrunk:80.2:77.7:459|pooled:92.2:89.4:408|none:1.7:3.9:304");
  await expect(nres).toContainText("as you predicted");
  await expect(nres).toContainText("reach the cap undecided");

  // the locked plan's registered report fills from the saved rows: 16 against 6 at n = 600 is inconclusive
  await page.goto("/notebook");
  await page.getByRole("button", { name: /^Replication plan · powered selection test, 600 seeds Meta/ }).click();
  const report = page.locator("[data-prereg-report]");
  await report.getByLabel("Saved experiment for the outcome").selectOption({ label: "Replication · selection test, seeds 781–1380" });
  await report.getByRole("button", { name: "↓ Fill" }).click();
  await expect(report).toHaveAttribute("data-prereg-report", "inconclusive");
  await expect(report.getByLabel("Outcome wins")).toHaveValue("16");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");
  await expect(report.locator("[data-report-test]")).toHaveAttribute("data-report-test", "true");
});

test("the sequential next replication: saved and locked, run from seed 1381, stops for an effect after 8 straight rescues, and its locked report supports it", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  let p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const nx = p.locator("[data-priorcv] [data-select-next]");
  await nx.getByLabel("Next replication prediction").selectOption("most");
  await nx.getByRole("button", { name: "▶ Compare a fixed and a sequential replication" }).click();
  // the cap chart: power rises with the cap while the average seeds barely move
  await expect(nx.locator("[data-select-next-caps]")).toHaveAttribute("data-select-next-caps", "8:9.1:202|12:23:280|16:42.6:339|24:63.1:411|32:73.6:446|37:77.7:459|48:81.4:472|64:83.2:479|96:83.8:480");
  await expect(nx.locator("[data-seqcap-point]")).toHaveCount(9);
  await page.mouse.move(0, 0);
  await nx.locator('[data-seqcap-point="6"]').focus();
  await expect(nx.locator('[data-seqcap-tip="6"]')).toContainText("cap 48 disagreements: passes 81.4% if the shrunken share is true");
  await expect(nx.locator("[data-select-next-caps]")).toContainText("a cap of 48 is the first to reach 80%");
  // under forced colours the lines keep apart by dash, and the no-effect series looks the same in both charts
  await page.emulateMedia({ forcedColors: "active" });
  const dash = (sel: string) => nx.locator(sel).getAttribute("stroke-dasharray");
  const capDashes = await Promise.all([0, 1, 2].map((k) => dash(`[data-seqcap-line="${k}"]`)));
  expect(new Set(capDashes).size).toBe(3);
  expect(await dash('[data-seqseeds-line="1"]')).toBe(capDashes[2]);
  expect(await dash('[data-seqseeds-line="0"]')).toBe(capDashes[0]);
  await page.emulateMedia({ forcedColors: "none" });
  await expect(nx.locator("[data-select-next-save]")).toHaveAttribute("data-select-next-save", "37|0.741");
  await nx.getByRole("button", { name: "✎ Save the sequential replication as a ready-to-lock pre-registration" }).click();
  await page.goto("/notebook");
  await page.getByRole("button", { name: /^Sequential replication plan · selection test, from seed 1381 Meta/ }).click();
  let pr = page.locator("[data-prereg]");
  await expect(pr.locator("[data-prereg-structured]")).toHaveAttribute("data-prereg-structured", "sprt|37");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(pr).toHaveAttribute("data-prereg", "locked");

  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const sq = p.locator("[data-priorcv] [data-select-seqrep]");
  const run = sq.getByRole("button", { name: "▶ Run the sequential replication from seed 1381" });
  await expect(run).toBeDisabled();
  await sq.getByLabel("Sequential replication prediction").selectOption("undecided");
  await run.click();
  const v = sq.locator("[data-select-seqrep-verdict]");
  await expect(v).toHaveAttribute("data-select-seqrep-verdict", "effect", { timeout: 200000 });
  await expect(v).toHaveAttribute("data-looks", "++++++++");
  await expect(v).toHaveAttribute("data-seeds", "1381-1532");
  await expect(v).toContainText("not what you predicted");
  await expect(sq.locator("[data-select-seqrep-caveat]")).toContainText("is not a 5% procedure");
  // corrected for stopping early: 0.5^(1/8) ≈ 0.917 instead of 8 of 8
  await expect(sq.locator("[data-select-seqrep-estimate]")).toHaveAttribute("data-select-seqrep-estimate", "0.917|0.631|0.997");
  // the four tries and the budget they spent
  const ts = p.locator("[data-priorcv] [data-select-sequence]");
  await ts.getByLabel("False-alarm budget prediction").selectOption("one");
  await ts.getByRole("button", { name: "▶ Count the false-alarm budget of the four tries" }).click();
  const tr = ts.locator("[data-select-sequence-result]");
  await expect(tr).toHaveAttribute("data-select-sequence-result", "prereg:0:0:2.5|powered:1:0:4.9|replication:0:0:7.3|sequential:1:?:10.9");
  await expect(tr).toContainText("not what you predicted");
  await expect(tr).toContainText("the number of tries belongs in the plan before the first one");
  await sq.getByRole("button", { name: "✎ Save the sequential replication's looks to the notebook (they can fill the registered report)" }).click();

  await page.goto("/notebook");
  await page.getByRole("button", { name: /^Sequential replication plan · selection test, from seed 1381 Meta/ }).click();
  pr = page.locator("[data-prereg]");
  const report = pr.locator("[data-prereg-report]");
  await expect(report.getByLabel("Outcome kind")).toHaveValue("sprt");
  await report.getByLabel("Saved experiment for the outcome").selectOption({ label: "Sequential replication · selection test, seeds 1381–1532" });
  await report.getByRole("button", { name: "↓ Fill" }).click();
  await expect(report).toHaveAttribute("data-prereg-report", "support");
  await expect(report.getByLabel("Outcome looks")).toHaveValue("++++++++");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");
});

test("non-inferiority of the robot's CDCL setting: unclear on the towers at 10%, out of reach on the road, passed on the towers at 20%", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const ni = page.locator("[data-planinferior]");
  const run = ni.getByRole("button", { name: "▶ Pilot, size, then the non-inferiority test" });
  await expect(run).toBeDisabled();
  await ni.getByLabel("Non-inferiority prediction").selectOption("not-shown");
  await run.click();
  const verdict = ni.locator("[data-planinferior-verdict]");
  await expect(verdict).toHaveAttribute("data-planinferior-verdict", "unclear", { timeout: 60000 });
  await expect(ni.locator("[data-planinferior-need]")).toHaveAttribute("data-planinferior-need", "59");
  await expect(verdict).toHaveAttribute("data-test", "1.053");
  await expect(verdict).toContainText("as you predicted");
  await ni.getByLabel("Non-inferiority problem").selectOption("road-5");
  await run.click();
  await expect(verdict).toHaveAttribute("data-planinferior-verdict", "unreachable", { timeout: 60000 });
  await expect(ni.getByRole("button", { name: "✎ Save the outcome to the notebook" })).toHaveCount(0);
  await ni.getByLabel("Non-inferiority problem").selectOption("towers-5");
  await ni.getByLabel("Non-inferiority margin").selectOption("0.2");
  await run.click();
  await expect(verdict).toHaveAttribute("data-planinferior-verdict", "non-inferior", { timeout: 60000 });
  await expect(verdict).toHaveAttribute("data-test", "1.009");
  await expect(verdict).toContainText("not what you predicted");
  await ni.getByRole("button", { name: "✎ Save the outcome to the notebook" }).click();
  const sp = ni.locator("[data-planspread]");
  await ni.getByLabel("Non-inferiority problem").selectOption("road-5");
  await sp.getByLabel("Pilot spread prediction").selectOption("wide");
  await sp.getByRole("button", { name: "▶ Six disjoint 30-instance pilots" }).click();
  const spread = sp.locator("[data-planspread-result]");
  await expect(spread).toHaveAttribute("data-range", "0.231", { timeout: 60000 });
  await expect(spread).toHaveAttribute("data-reachable", "3");
  await expect(spread).toHaveAttribute("data-pooled", "1.173");
  await expect(sp.locator('[data-spread-window="31"]')).toHaveAttribute("data-need", "197");
  await expect(spread).toContainText("as you predicted");
  await expect(sp.locator("[data-spread-chart] circle")).toHaveCount(6);
  // keyboard: focusing a dot shows its window, and Tab moves to the next one
  await sp.locator('[data-spread-dot="0"]').focus();
  await expect(sp.locator('[data-spread-tip="0"]')).toContainText("Seeds 31–60: ×1.128; a test planned from it needs 197 instances");
  await page.keyboard.press("Tab");
  await expect(sp.locator('[data-spread-tip="1"]')).toContainText("Seeds 61–90");
  await sp.locator('[data-spread-dot="2"]').hover();
  await expect(sp.locator('[data-spread-tip="2"]')).toContainText("×1.343");
  const re = ni.locator("[data-planreestimate]");
  await ni.getByLabel("Non-inferiority problem").selectOption("towers-5");
  await ni.getByLabel("Non-inferiority margin").selectOption("0.1");
  await re.getByLabel("Re-estimation prediction").selectOption("different");
  await re.getByRole("button", { name: "▶ Fixed plan against re-estimating the spread halfway" }).click();
  const rr = re.locator("[data-planreestimate-result]");
  await expect(rr).toHaveAttribute("data-final", "200", { timeout: 90000 });
  await expect(rr).toHaveAttribute("data-fixed", "unclear");
  await expect(rr).toHaveAttribute("data-adjusted", "non-inferior");
  await expect(rr).toContainText("as you predicted");
  await re.getByRole("button", { name: "✎ Save the re-estimated test to the notebook" }).click();
  const chk = re.locator("[data-reestimate-check]");
  await chk.getByLabel("Re-estimation error prediction").selectOption("same");
  await chk.getByRole("button", { name: "▶ 8,000 synthetic studies with the truth known" }).click();
  const simr = chk.locator("[data-reestimate-sim]");
  await expect(simr).toHaveAttribute("data-fixed-rate", "2.5", { timeout: 30000 });
  await expect(simr).toHaveAttribute("data-adjusted-rate", "2");
  await expect(simr).toContainText("as you predicted");
  const pw = re.locator("[data-reestimate-power]");
  await pw.getByLabel("Power curve prediction").selectOption("higher");
  await pw.getByRole("button", { name: "▶ Power curve at seven true ratios" }).click();
  const curve = pw.locator("[data-reestimate-curve]");
  await expect(curve).toHaveAttribute("data-shift", "2.3", { timeout: 30000 });
  await expect(curve).toHaveAttribute("data-at-margin", "2.6|2.6");
  await expect(curve).toContainText("as you predicted");
  await pw.locator('[data-curve-point="2"]').focus();
  await expect(pw.locator('[data-curve-tip="2"]')).toContainText("True ×1.000: fixed 70.9%, re-estimated 74.4% of 1295 tested studies");
  await page.keyboard.press("Tab");
  await expect(pw.locator('[data-curve-tip="3"]')).toContainText("True ×1.025");
  await pw.getByText("Table view").click();
  await expect(pw.locator("[data-curve-table] tbody tr")).toHaveCount(7);
  // counted over every study, the studies whose pilot ruled the test out count as no pass
  await pw.getByRole("button", { name: "every study" }).click();
  await expect(pw.getByRole("button", { name: "every study" })).toHaveAttribute("aria-pressed", "true");
  await pw.locator('[data-curve-point="2"]').focus();
  await expect(pw.locator('[data-curve-tip="2"]')).toContainText("True ×1.000: fixed 61.2%");
  await expect(pw.locator('[data-curve-tip="2"]')).toContainText("of all 1500 studies (205 never ran a test)");
  const pc = re.locator("[data-pilot-check]");
  await pc.getByLabel("Pilot size prediction").selectOption("closer");
  await pc.getByRole("button", { name: "▶ Power curves with 30-, 60- and 90-instance pilots" }).click();
  const ps = pc.locator("[data-pilot-size]");
  await expect(ps).toHaveAttribute("data-at-one", "70.9|75|77.2", { timeout: 30000 });
  await expect(ps).toHaveAttribute("data-tested-at-margin", "229|95|52");
  await expect(ps).toContainText("as you predicted");
  await expect(pc.locator("[data-pilot-legend]")).toHaveAttribute("data-pilot-legend", "3");
  await pc.locator('[data-pilot-point="2"]').focus();
  await expect(pc.locator('[data-pilot-tip="2"]')).toContainText("90 → 77.2% of 1437");
  await page.goto("/notebook");
  await expect(page.getByRole("button", { name: /^Non-inferiority test · towers-5, margin 20%, instances 301–310/ })).toHaveCount(1);
  // the saved re-estimated test fills a registered report planned the same way, interim SD included
  await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
  await page.getByLabel("Experiment name").fill("Towers re-estimated");
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("At most 10% dearer on the towers.");
  await pr.getByLabel("Test and outcome measure").fill("95% interval of the geometric-mean ratio, seeds from 301.");
  await pr.getByLabel("Power calculation").selectOption("ratio");
  await pr.getByLabel("Pilot mean log ratio").fill("0.034");
  await pr.getByLabel("Pilot SD").fill("0.166");
  await pr.getByLabel("Margin", { exact: true }).selectOption("noninferiority");
  await pr.getByLabel("re-estimate the SD halfway").check();
  await pr.getByLabel("Re-estimation cap").fill("200");
  await pr.getByRole("button", { name: "Compute" }).click();
  await expect(pr.locator("[data-prereg-plan]")).toContainText("at most 200");
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await pr.getByLabel("Decision rule").fill("Non-inferior if the top stays below 1.1.");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  const report = pr.locator("[data-prereg-report]");
  await report.getByLabel("Saved experiment for the outcome").selectOption({ label: "Re-estimated test · towers-5, margin 10%, instances 301–500" });
  await report.getByRole("button", { name: "↓ Fill" }).click();
  await expect(report.getByLabel("Outcome interim SD")).toHaveValue("0.3402");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");
  await expect(report.locator("[data-report-size]")).toContainText("200 of the 200 instances");
  await expect(report).toHaveAttribute("data-prereg-report", "non-inferior");
});

test("the guided registered-report tour: pilot alone, plan and lock in the notebook, run and save the test, fill and write the report", async ({ page }) => {
  await page.goto("/notebook#tour");
  const tour = page.locator("[data-tour]");
  await expect(tour).toHaveAttribute("data-tour", "0|start");
  await tour.getByRole("button", { name: "+ Start" }).click();
  await expect(tour).toHaveAttribute("data-tour", "1|pilot");

  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const pp = page.locator("[data-planpowered]");
  await pp.getByRole("button", { name: "▶ Pilot only (no test instances)" }).click();
  const pilot = pp.locator("[data-planpilot-mean]");
  await expect(pilot).toHaveAttribute("data-planpilot-mean", "-0.095", { timeout: 60000 });
  await expect(pilot).toHaveAttribute("data-planpilot-sd", "0.169");
  await expect(pilot).toHaveAttribute("data-planpilot-signs", "18/12");
  await expect(pp.locator("[data-planpowered-result]")).toHaveCount(0);

  await page.goto("/notebook#tour");
  await expect(tour).toHaveAttribute("data-tour", "1|pilot");
  const pr = page.locator("[data-prereg]");
  await pr.getByLabel("Hypothesis to test").fill("On fresh instances the pick reads fewer literals than the default.");
  await pr.getByLabel("Test and outcome measure").fill("95% interval of the geometric-mean read ratio on instances from 61.");
  await pr.getByLabel("Power calculation").selectOption("ratio");
  await pr.getByLabel("Pilot mean log ratio").fill("-0.095");
  await pr.getByLabel("Pilot SD").fill("0.169");
  await pr.getByRole("button", { name: "Compute" }).click();
  await pr.getByRole("button", { name: "↓ Use this size" }).click();
  await pr.getByLabel("Decision rule").fill("Support if the whole interval lies below 1.");
  await expect(tour).toHaveAttribute("data-tour", "3|lock");
  await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
  await expect(tour).toHaveAttribute("data-tour", "4|run");

  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  await pp.getByLabel("Planning power prediction").selectOption("few");
  await pp.getByLabel("Planning powered test prediction").selectOption("holds");
  await pp.getByRole("button", { name: "▶ Pilot, power analysis, then one test on the robot with 4 balls" }).click();
  await pp.getByRole("button", { name: "✎ Save the outcome to the notebook" }).click({ timeout: 60000 });

  await page.goto("/notebook#tour");
  await expect(tour).toHaveAttribute("data-tour", "5|fill");
  await tour.getByRole("button", { name: "Open the entry" }).click();
  const report = page.locator("[data-prereg-report]");
  await report.getByLabel("Saved experiment for the outcome").selectOption({ label: "Powered CDCL pick test · robot-4, instances 61–85" });
  await report.getByRole("button", { name: "↓ Fill" }).click();
  await expect(report).toHaveAttribute("data-prereg-report", "support");
  await expect(report.locator("[data-report-size]")).toHaveAttribute("data-report-size", "true");
  await expect(report.locator("[data-report-power]")).toHaveAttribute("data-report-power", /^8\d\|/);
  await expect(tour).toHaveAttribute("data-tour", "6|write");
  await report.getByRole("button", { name: "↓ Write the report into Results" }).click();
  await expect(tour).toHaveAttribute("data-tour", "7|done");
  await expect(page.getByRole("textbox", { name: "Results", exact: true })).toHaveValue(/Power: 8\d% as planned/);
});

test("the notebook's registered reports: Holm's correction across two locked sign tests, a filter and an export", async ({ page }) => {
  await page.goto("/notebook");
  const register = async (name: string, wins: string, losses: string, n: string) => {
    await page.getByRole("button", { name: "+ New pre-registered entry" }).click();
    await page.getByLabel("Experiment name").fill(name);
    const pr = page.locator("[data-prereg]");
    await pr.getByLabel("Hypothesis to test").fill("The rule solves more.");
    await pr.getByLabel("Test and outcome measure").fill("Paired sign test.");
    await pr.getByLabel("Sample size and how it was chosen").fill(n);
    await pr.getByLabel("Decision rule").fill("p < 0.05 with more wins.");
    await pr.getByRole("button", { name: "🔒 Lock the pre-registration" }).click();
    const report = pr.locator("[data-prereg-report]");
    await report.getByLabel("Outcome wins").fill(wins);
    await report.getByLabel("Outcome losses").fill(losses);
    await report.getByLabel("Outcome n").fill(n);
  };
  await register("Powered test", "14", "3", "420");
  await register("Smaller test", "6", "1", "180");
  await page.getByRole("button", { name: "+ New entry" }).click();
  const panel = page.locator("[data-reports-panel]");
  await expect(panel).toHaveAttribute("data-reports-panel", "2|2|1");
  await expect(panel.locator('[data-report-row="Powered test"]')).toHaveAttribute("data-survives", "true");
  await expect(panel.locator('[data-report-row="Powered test"]')).toHaveAttribute("data-holm", "0.0255");
  await expect(panel.locator('[data-report-row="Smaller test"]')).toHaveAttribute("data-holm", "0.125");
  // two locked tries at 5% each: up to 9.75% that one passes when neither hypothesis is true
  await expect(panel.locator("[data-reports-anyfalse]")).toHaveAttribute("data-reports-anyfalse", "2|9.8");
  await panel.getByRole("button", { name: /^Show only these/ }).click();
  await expect(page.getByRole("button", { name: /^Untitled experiment/ })).toHaveCount(0);
  const dl = page.waitForEvent("download");
  await panel.getByRole("button", { name: "⤓ Markdown (registered reports only)" }).click();
  expect((await dl).suggestedFilename()).toBe("reasoning-lab-registered-reports.md");
});

test("the Exam Lab's research-methods topic: forty-two checked questions on power, peeking, Holm and the winner's curse", async ({ page }) => {
  await page.goto("/exam?topic=meta-reasoning");
  await expect(page.getByLabel("Topic", { exact: true })).toHaveValue("meta-reasoning");
  await expect(page.locator("fieldset")).toHaveCount(42);
  const sign = page.locator("fieldset", { hasText: "two-sided sign-test p-value" });
  await sign.getByLabel("Numeric answer").fill("0.125");
  await sign.getByRole("button", { name: "Check answer" }).click();
  await expect(sign).toContainText("Correct.");
  const holm = page.locator("fieldset", { hasText: "Holm's step-down correction" });
  await holm.getByLabel("Numeric answer").fill("3");
  await holm.getByRole("button", { name: "Check answer" }).click();
  await expect(holm).toContainText("Incorrect.");
  await expect(holm).toContainText("0.05 / 3");
  await expect(page.locator("[data-question-source]")).toHaveCount(0);
  await page.getByLabel("Walkthrough section").selectOption("windows");
  await expect(page.locator("fieldset")).toHaveCount(2);
  await expect(page.locator('[data-exam-section-link="windows"]')).toHaveAttribute("href", "/meta-reasoning/study#windows");
  await page.getByLabel("Walkthrough section").selectOption("none");
  await expect(page.locator("fieldset")).toHaveCount(17);
  await expect(page.locator("[data-exam-section-link]")).toHaveCount(0);
  await page.getByLabel("Walkthrough section").selectOption("all");
  await expect(page.locator("fieldset")).toHaveCount(42);
  const large = page.locator("fieldset", { hasText: "What does p = 0.69 support?" });
  await large.getByRole("button", { name: /probably do not differ by as much as 0\.3/ }).click();
  await large.getByRole("button", { name: "Check answer" }).click();
  await expect(large).toContainText("Correct.");
  await expect(sign.locator("[data-question-source]")).toHaveCount(0);
  await large.locator('[data-question-source="meta-reasoning-35"]').click();
  await expect(page).toHaveURL(/\/meta-reasoning\/study#agree-power$/);
  await expect(page.locator("#agree-power")).toBeInViewport();
  await expect(page.locator("[data-study-practice]")).toHaveCount(22);
  await expect(page.locator("[data-study-missed]")).toHaveAttribute("data-study-missed", "0");
  // the question answered above is the agreement-power section's only one
  const score = page.locator('[data-study-practice="agree-power"] + [data-study-practice-score]');
  await expect(score).toHaveAttribute("data-study-practice-score", "1/1/1");
  await expect(score).toHaveText("your latest answers: 1 of 1 right");
  await expect(page.locator('[data-study-practice="windows"] + [data-study-practice-score]')).toHaveText("not tried yet");
  const practice = page.locator('[data-study-practice="windows"]');
  await expect(practice).toHaveAttribute("href", "/exam?topic=meta-reasoning&section=windows");
  await expect(practice).toHaveText("Practise this section (2 questions) →");
  await practice.click();
  await expect(page).toHaveURL(/\/exam\?topic=meta-reasoning&section=windows$/);
  await expect(page.getByLabel("Walkthrough section")).toHaveValue("windows");
  await expect(page.locator("fieldset")).toHaveCount(2);
  // one study question answered is not yet the research path's study step
  await page.goto("/knowledge-map#paths");
  await page.getByRole("button", { name: /Research track: should the agent rethink its strategy\?/ }).click();
  await expect(page.locator('[data-step="meta-study"]')).toHaveAttribute("data-done", "0");
  // a wrong answer on a study question shows up in the section menu and in the walkthrough's review link
  await page.goto("/exam?topic=meta-reasoning&section=windows");
  const windows = page.locator("fieldset", { hasText: "six disjoint windows" });
  await windows.getByRole("button", { name: "That the rule must have been fitted badly on that window" }).click();
  await windows.getByRole("button", { name: "Check answer" }).click();
  await expect(windows).toContainText("Incorrect.");
  await expect(page.locator('select[aria-label="Walkthrough section"] option[value="windows"]')).toHaveText("Six windows of fresh towers (2; 0 right)");
  await page.goto("/meta-reasoning/study");
  await expect(page.locator("[data-study-missed]")).toHaveAttribute("data-study-missed", "1");
  await page.getByRole("link", { name: "Review the 1 study question you missed →" }).click();
  await expect(page).toHaveURL(/\/exam\?topic=meta-reasoning&section=missed$/);
  await expect(page.getByLabel("Walkthrough section")).toHaveValue("missed");
  await expect(page.locator("fieldset")).toHaveCount(1);
  await expect(page.locator("fieldset")).toContainText("six disjoint windows");
});

test("the per-family CDCL pick on the robot with 4 balls: a pilot sets the sample size, then one pre-registered test", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const pp = page.locator("[data-planpowered]");
  const go = pp.getByRole("button", { name: "▶ Pilot, power analysis, then one test on the robot with 4 balls" });
  await pp.getByLabel("Planning power prediction").selectOption("mid");
  await expect(go).toBeDisabled();
  await pp.getByLabel("Planning powered test prediction").selectOption("holds");
  await go.click();
  await expect(pp.locator("[data-planpowered-need]")).toHaveAttribute("data-planpowered-need", "25", { timeout: 60000 });
  await expect(pp.locator("[data-planpowered-need]")).toHaveAttribute("data-need-half", "99");
  await expect(pp.locator("[data-planpowered-need]")).toContainText("not what you predicted");
  await expect(pp.locator("[data-planpowered-verdict]")).toHaveAttribute("data-planpowered-verdict", "holds");
  await expect(pp.locator("[data-planpowered-verdict]")).toHaveAttribute("data-test", "0.928");
  await expect(pp.locator("[data-planpowered-verdict]")).toHaveAttribute("data-signs", "15/10");
  await expect(pp.locator("[data-planpowered-verdict]")).toContainText("as you predicted");
  const sq = pp.locator("[data-plansequential]");
  await sq.getByLabel("Sequential planning prediction").selectOption("effect");
  await sq.getByRole("button", { name: "▶ Run the sequential sign test (at most 200 instances)" }).click();
  await expect(sq.locator("[data-plansequential-verdict]")).toHaveAttribute("data-stopped", "47", { timeout: 60000 });
  await expect(sq.locator("[data-plansequential-verdict]")).toHaveAttribute("data-plansequential-verdict", "effect");
  await expect(sq.locator("[data-plansequential-verdict]")).toHaveAttribute("data-signs", "33/14");
  await expect(sq.locator("[data-plansequential-verdict]")).toHaveAttribute("data-peek", "42");
  await pp.getByLabel("Powered test problem").selectOption("robot-3");
  await expect(pp.locator("[data-planpowered-result]")).toHaveCount(0);
  await pp.getByRole("button", { name: "▶ Pilot, power analysis, then one test on the robot with 3 balls" }).click();
  await expect(pp.locator("[data-planpowered-need]")).toHaveAttribute("data-planpowered-need", "16", { timeout: 60000 });
  await expect(pp.locator("[data-planpowered-verdict]")).toHaveAttribute("data-test", "0.939");
  await expect(pp.locator("[data-planpowered-verdict]")).toHaveAttribute("data-signs", "10/6");
});

test("CDCL restarts and deletion: predict, solve one formula four ways, then a 30-formula batch", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const c = page.locator("[data-cdclrs]");
  const go = c.getByRole("button", { name: "▶ Solve with 4 variants" });
  await expect(go).toBeDisabled();
  await c.getByLabel("Restart prediction").selectOption("fewer");
  await go.click();
  await expect(c.locator("[data-cdclrs-verdict]")).toHaveAttribute("data-cdclrs-verdict", "fewer");
  await expect(c.locator("[data-cdclrs-verdict]")).toContainText("plain CDCL needed 1397 conflicts and restarts 823");
  await expect(c.locator('[data-cdclrs-row="deletion"]')).toHaveAttribute("data-conflicts", "1303");
  await expect(c.locator("[data-cdclrs-result] .recharts-line")).toHaveCount(4);
  await expect(c.locator('[data-cdclrs-row="plain"] [data-cdclrs-reads]')).toHaveText("3,142,670");
  await c.getByLabel("Propagation scheme").selectOption("watched");
  await go.click();
  await expect(c.locator("[data-cdclrs-verdict]")).toContainText("plain CDCL needed 1085 conflicts and restarts 783");
  await expect(c.locator('[data-cdclrs-row="plain"] [data-cdclrs-reads]')).toHaveText("586,620");
  await c.getByLabel("Propagation scheme").selectOption("occurrence");
  await c.getByLabel("variables (restarts)").fill("80");
  await c.getByRole("button", { name: "▶ Batch: 30 random formulas, 80 variables" }).click();
  await expect(c.locator("[data-cdclrs-batch-row]")).toHaveCount(4, { timeout: 30000 });
  await c.getByLabel("CDCL formula").selectOption("planning");
  await c.getByLabel("CDCL planning problem").selectOption("delivery");
  await c.getByLabel("horizon T (restarts)").fill("4");
  await go.click();
  await expect(c.locator("[data-cdclrs-result]")).toContainText("unsatisfiable (all four agree)");
});

test("logic DPLL tab: predict, reveal, and replay propagation to the conflict", async ({ page }) => {
  await page.goto("/logic");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByRole("button", { name: "DPLL on clauses (CNF)" }).click();
  const d = page.locator("[data-dpll]");
  await d.getByLabel("DPLL prediction").selectOption("unsat");
  await d.getByRole("button", { name: "Reveal" }).click();
  await expect(d.locator("[data-dpll-verdict]")).toContainText("Unsatisfiable");
  await expect(d.locator("[data-dpll-verdict]")).toContainText("Your prediction was right.");
  await d.getByRole("button", { name: "Run to end" }).click();
  await expect(d.locator("[data-dpll-step]")).toContainText("Conflict");
  await expect(d.locator('[data-dpll-clause="1"]')).toHaveAttribute("data-status", "conflict");
});

test("merge-and-shrink: predict, build at six bounds, and see h* recovered with no bound", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const m = page.locator("[data-mas]");
  await m.getByLabel("Merge-and-shrink problem").selectOption("gripper3");
  await m.getByLabel("Merge-and-shrink prediction").selectOption("exact");
  await m.getByRole("button", { name: /Build with N = 4, 16, 64, 256, 1024, ∞/ }).click();
  await expect(m.locator("[data-mas-verdict]")).toContainText("h(start) = 9 and h* = 9");
  await expect(m.locator('[data-mas-row="∞"]')).toContainText("2,032");
  await expect(m.locator('[data-mas-row="4"]')).toContainText("yes");
  await m.locator('[data-mas-row="4"]').getByRole("button", { name: "steps" }).click();
  await expect(m.locator("[data-mas-steps]")).toContainText("different h combined (lossy)");
});

test("heuristic portfolio: predict, run five controllers on 30 seeds, and inspect the meta-level decisions", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  const go = p.getByRole("button", { name: "▶ Run 5 controllers on 30 seeds" });
  await expect(go).toBeDisabled();
  await p.getByLabel("Portfolio prediction").selectOption("learned");
  await go.click();
  await expect(p.locator("[data-portfolio-verdict]")).toContainText("E · Learned prior came out ahead, as you predicted", { timeout: 60000 });
  await expect(p.locator("[data-portfolio-prior]")).toContainText("learned on seeds 101–130");
  await expect(p.locator('[data-portfolio-trace="learned"]').getByRole("list", { name: "Learned-prior decisions" })).toBeVisible();
  await expect(p.locator('[data-portfolio-row="fixed"]')).toContainText("30 / 30");
  await expect(p.locator("[data-portfolio-alone]")).toContainText("A* · LM-cut 30/30");
  await expect(p.locator('[data-portfolio-trace="meta"]').getByRole("list", { name: "Meta-level decisions" })).toBeVisible();
});

test("merge strategies: compare goal-first, random, shared-action and look-ahead merging, with and without label reduction", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const m = page.locator("[data-mas]");
  await m.getByLabel("Merge-and-shrink problem").selectOption("road");
  await m.getByLabel("Comparison bound").selectOption("64");
  await m.getByRole("button", { name: "▶ Compare 5 strategies × label reduction" }).click();
  const c = m.locator("[data-mas-compare]");
  await expect(c.locator('[data-mas-compare-row="linear-goal"]')).toContainText("30610");
  await expect(c.locator('[data-mas-compare-row="linear-random"]')).toContainText("304");
  await expect(c.locator('[data-mas-compare-row="linear-random+lr"]')).toContainText("5");
  await expect(c.locator('[data-mas-compare-row="lookahead"] [data-mas-trials]')).toHaveText("194");
  await expect(c.locator("[data-mas-compare-row]")).toHaveCount(10);
});

test("merge strategies on 10 random instances: look-ahead saves expansions and pays in states built", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const l = page.locator("[data-mas-league]");
  await l.getByLabel("Merge league domain").selectOption("gripper");
  await l.getByRole("button", { name: "▶ 5 strategies on 10 random instances" }).click();
  await expect(l.locator("[data-mas-league-row]")).toHaveCount(5, { timeout: 60000 });
  await expect(l.locator('[data-mas-league-row="linear-goal"]')).toHaveAttribute("data-expanded", "38.7");
  await expect(l.locator('[data-mas-league-row="lookahead"]')).toHaveAttribute("data-expanded", "33.4");
  await expect(l.locator('[data-mas-league-row="lookahead"]')).toHaveAttribute("data-built", "6057");
  await l.getByLabel("Merge league axis").selectOption("shrink");
  await l.getByRole("button", { name: "▶ 3 shrink strategies on 10 random instances" }).click();
  await expect(l.locator('[data-mas-league-row="random"]')).toHaveAttribute("data-expanded", "132.5", { timeout: 60000 });
  await expect(l.locator('[data-mas-league-row="h"]')).toHaveAttribute("data-expanded", "38.7");
  await expect(l.locator("[data-mas-shrink-note]")).toBeVisible();
  await l.getByLabel("Merge league axis").selectOption("step");
  const step = l.getByRole("button", { name: "▶ 12 step rules on 10 random instances" });
  await expect(step).toBeDisabled();
  await l.getByLabel("Step rule prediction").selectOption("fewer");
  await step.click();
  await expect(l.locator("[data-mas-step-verdict]")).toHaveAttribute("data-mas-step-verdict", "same", { timeout: 60000 });
  await expect(l.locator("[data-mas-step-verdict]")).toContainText("not what you predicted");
  await expect(l.locator('[data-mas-league-row="step-25"]')).toHaveAttribute("data-expanded", "43.9");
  await expect(l.locator('[data-mas-league-row="h-labels"] [data-label-work]')).toHaveAttribute("data-label-work", "29936");
  await expect(l.locator("[data-mas-spread]")).toHaveAttribute("data-mas-spread", "0 / 121");
  await expect(l.locator("[data-mas-check2]")).toHaveAttribute("data-mas-check2", "37.6|1644");
  await expect(l.locator("[data-mas-check-plan]")).toHaveAttribute("data-mas-check-plan", "37.6|132.5");
  await expect(l.locator("[data-mas-check-plan]")).toContainText("more than A* then needs");
  await expect(l.locator("[data-mas-search]")).toBeVisible();
  await expect(l.locator("[data-mas-search-astar]")).toBeVisible();
  // robot at N = 64: against goal distance with the same label reduction, only full A* scoring saves anything, and it needs thousands of searches
  await expect(l.locator("[data-mas-breakeven-row]")).toHaveCount(3);
  await expect(l.locator("[data-mas-breakeven]")).toHaveAttribute("data-mas-breakeven", "6,125|never|never");
  // the honest shared plan: voted on instances 1–3, tested on 4–10 and on larger instances
  const vt = l.locator("[data-mas-vote]");
  await vt.getByLabel("Shared plan prediction").selectOption("fewer");
  await vt.getByRole("button", { name: "▶ Vote on 3, test on 7 held-out and 10 larger" }).click();
  await expect(vt.locator("[data-mas-vote-verdict]")).toHaveAttribute("data-mas-vote-verdict", "same", { timeout: 60000 });
  await expect(vt.locator("[data-mas-vote-verdict]")).toHaveAttribute("data-held-out", "24.6|24.6|24");
  await expect(vt.locator("[data-mas-vote-verdict]")).toContainText("not what you predicted");
  await vt.getByLabel("Vote size prediction").selectOption("5");
  await vt.getByRole("button", { name: "▶ Vote with 1, 3 and 5 training instances" }).click();
  await expect(vt.locator("[data-mas-vote-size-verdict]")).toHaveAttribute("data-mas-vote-size-verdict", "1", { timeout: 60000 });
  await expect(vt.locator("[data-mas-vote-size-verdict]")).toHaveAttribute("data-shared", "29.6|29.6|46.2");
  await expect(vt.locator("[data-mas-vote-size-verdict]")).toHaveAttribute("data-weighted", "46.2");
  await expect(vt.locator("[data-mas-vote-size-verdict]")).toHaveAttribute("data-transfer", "57.8");
  await expect(vt.locator("[data-mas-vote-size-verdict]")).toHaveAttribute("data-fact", "29.6");
  await expect(vt.locator("[data-mas-vote-size-verdict]")).toHaveAttribute("data-fact-transfer", "51.8");
  await expect(vt.locator("[data-mas-vote-set]")).toHaveAttribute("data-set-transfer", "29.6");
  await expect(vt.locator("[data-mas-vote-set]")).toHaveAttribute("data-set-matched", "73%");
  await expect(vt.locator("[data-mas-vote-set]")).toHaveAttribute("data-fact-matched", "97%");
  await expect(vt.locator("[data-mas-vote-set]")).toHaveAttribute("data-set-voted", "0");
  await expect(vt.locator("[data-mas-vote-set]")).toContainText("the voted plan is goal distance everywhere");
  await expect(vt.locator("[data-mas-vote-depth]")).toHaveAttribute("data-depth-transfer", "29.6");
  await expect(vt.locator("[data-mas-vote-depth]")).toHaveAttribute("data-depth-matched", "86%");
  await expect(vt.locator("[data-mas-vote-stump]")).toHaveAttribute("data-stump", "46.2");
  await expect(vt.locator("[data-mas-vote-stump]")).toHaveAttribute("data-stump-transfer", "29.6");
  await expect(vt.locator("[data-mas-vote-stump]")).toHaveAttribute("data-stump-rule", "forced|bisim|h");
  await expect(vt.locator("[data-mas-vote-stump-exp]")).toHaveAttribute("data-stump-exp", "29.6");
  await expect(vt.locator("[data-mas-vote-stump-exp]")).toHaveAttribute("data-stump-exp-transfer", "76.2");
  await expect(vt.locator("[data-mas-vote-stump-exp]")).toHaveAttribute("data-stump-exp-transfer-rule", "all-bisim");
  const bd = l.locator("[data-mas-bounds]");
  await bd.getByLabel("Across-bounds prediction").selectOption("safe");
  await bd.getByRole("button", { name: "▶ Choose at two bounds, test at the third" }).click();
  await expect(bd.locator("[data-mas-bounds-verdict]")).toHaveAttribute("data-mas-bounds-verdict", "hurts", { timeout: 60000 });
  await expect(bd.locator("[data-mas-bounds-verdict]")).toHaveAttribute("data-joint", "4:107.8/107.8,9:85.4/52.4,64:29.6/29.6");
  await expect(bd.locator('[data-mas-bounds-row="64-4"]')).toHaveAttribute("data-shared", "76.2");
  await expect(bd.locator("[data-mas-bounds-verdict]")).toHaveAttribute("data-bound-same", "1");
  await expect(bd.locator('[data-mas-bounds-row="bound-9-4+64"]')).toHaveAttribute("data-shared", "85.4");
  await expect(vt.locator("[data-mas-vote-variants]")).toContainText("does not carry over");
});

test("meta-level regimes: two budgets, two sizes and three domains, and nowhere does the meta level pay", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const rg = p.locator("[data-priorcv] [data-regime]");
  await rg.getByLabel("Regime prediction").selectOption("pays");
  await rg.getByRole("button", { name: "▶ 2 budgets × 2 sizes × 3 domains" }).click();
  await expect(rg.locator("[data-regime-verdict]")).toHaveAttribute("data-regime-verdict", "never", { timeout: 240000 });
  await expect(rg.locator("[data-regime-verdict]")).toHaveAttribute("data-worst", "blocks-larger-250:38");
  await expect(rg.locator("[data-regime-verdict]")).toHaveAttribute("data-solves-less", "13");
  await expect(rg.locator("[data-regime-verdict]")).toContainText("rescues 5 of them");
  await expect(rg.locator('[data-regime-row="blocks-larger-250"] [data-variant="split"]')).toHaveAttribute("data-only", "5/33");
  await expect(rg.locator("[data-regime-oracle]")).toHaveAttribute("data-rescuable", "26");
  await expect(rg.locator("[data-regime-oracle]")).toHaveAttribute("data-roomiest", "blocks-larger-1000:37%");
  await expect(rg.locator('[data-regime-row="blocks-larger-1000"] [data-oracle]')).toHaveAttribute("data-oracle", "2|279.2|176.5");
  await rg.getByLabel("Third member").selectOption("add");
  await expect(rg.locator("[data-regime-result]")).toHaveCount(0);
  await rg.getByRole("button", { name: "▶ 2 budgets × 2 sizes × 3 domains" }).click();
  await expect(rg.locator("[data-regime-verdict]")).toHaveAttribute("data-third", "add", { timeout: 240000 });
  await expect(rg.locator("[data-regime-verdict]")).toHaveAttribute("data-regime-verdict", "never");
  await expect(rg.locator("[data-regime-verdict]")).toHaveAttribute("data-total-failed", "0");
  await expect(rg.locator("[data-regime-oracle]")).toHaveAttribute("data-rescuable", "0");
  await expect(rg.locator("[data-regime-oracle]")).toContainText("saves nothing in any cell");
  await expect(rg.locator("[data-regime-verdict]")).toContainText("A better member did what no meta-level controller did");
});

test("algorithm selection: choosing one member at the start solves more one size up at 250, and the gain shrinks on fresh seeds", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const sl = p.locator("[data-priorcv] [data-select]");
  await sl.getByLabel("Selection prediction").selectOption("neither");
  await sl.getByRole("button", { name: "▶ Select per instance, one size up, 2 budgets" }).click();
  await expect(sl.locator("[data-select-verdict]")).toHaveAttribute("data-select-verdict", "more", { timeout: 240000 });
  await expect(sl.locator("[data-select-verdict]")).toHaveAttribute("data-chosen", "250:10/0,1000:2/7");
  await expect(sl.locator('[data-select-row="250-oracle"]')).toHaveAttribute("data-only", "17/0");
  await expect(sl.locator("[data-select-verdict]")).toContainText("not what you predicted");
  const rp = sl.locator("[data-select-rep]");
  await rp.getByLabel("Replication prediction").selectOption("holds");
  await rp.getByRole("button", { name: "▶ Replicate on fresh seeds and other domains" }).click();
  await expect(rp.locator("[data-select-rep-verdict]")).toHaveAttribute("data-select-rep-verdict", "weaker", { timeout: 240000 });
  await expect(rp.locator('[data-select-rep-row="blocks-91-180"]')).toHaveAttribute("data-only", "4/2");
  await expect(rp.locator('[data-select-rep-row="blocks-1-180"]')).toHaveAttribute("data-only", "7/0");
  const pg = sl.locator("[data-select-prereg]");
  await pg.getByLabel("Pre-registered prediction").selectOption("clear");
  await pg.getByRole("button", { name: "▶ Fix the rule on 1–180, test once on 181–360" }).click();
  await expect(pg.locator("[data-select-prereg-verdict]")).toHaveAttribute("data-select-prereg-verdict", "direction", { timeout: 120000 });
  await expect(pg.locator("[data-select-prereg-verdict]")).toHaveAttribute("data-only", "6/1");
  await expect(pg.locator("[data-select-prereg-rule]")).toHaveAttribute("data-select-prereg-rule", "ff|5.5|ff|gc");
  const pw = pg.locator("[data-select-power]");
  await pw.getByLabel("Power prediction").selectOption("enough");
  await pw.getByRole("button", { name: "▶ Compute the sign test's power" }).click();
  await expect(pw.locator("[data-select-power-verdict]")).toHaveAttribute("data-select-power-verdict", "few");
  await expect(pw.locator('[data-select-power-row="test"]')).toHaveAttribute("data-need", "420");
  await expect(pw.locator('[data-select-power-row="test"]')).toHaveAttribute("data-power", "0.315");
  await expect(pw.locator('[data-select-power-row="train"]')).toHaveAttribute("data-power", "0.704");
});

test("the powered test on 420 fresh seeds comes out clear, and a sequential test would have stopped at instance 184", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const pw = p.locator("[data-priorcv] [data-select-powered]");
  await pw.getByLabel("Powered test prediction").selectOption("direction");
  await pw.getByRole("button", { name: "▶ Test once on 420 fresh seeds (361–780)" }).click();
  await expect(pw.locator("[data-select-powered-verdict]")).toHaveAttribute("data-select-powered-verdict", "clear", { timeout: 270000 });
  await expect(pw.locator("[data-select-powered-verdict]")).toHaveAttribute("data-only", "14/3");
  await expect(pw.locator("[data-select-powered-verdict]")).toContainText("not what you predicted");
  const sq = pw.locator("[data-select-sequential]");
  await sq.getByLabel("Sequential prediction").selectOption("early");
  await sq.getByRole("button", { name: "▶ Run the sequential test and simulate its error rates" }).click();
  await expect(sq.locator("[data-select-sequential-verdict]")).toHaveAttribute("data-stopped", "184");
  await expect(sq.locator("[data-select-sequential-verdict]")).toHaveAttribute("data-select-sequential-verdict", "early");
  await expect(sq.getByRole("table", { name: "Sequential test error rates" }).locator("[data-select-sequential-row]")).toHaveCount(2);
});

test("the selection effect ends right after budget 250", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const b = p.locator("[data-priorcv] [data-select-boundary]");
  await b.getByLabel("Boundary prediction").selectOption("500");
  await b.getByRole("button", { name: "▶ Apply the fixed rule at five budgets" }).click();
  await expect(b.locator("[data-select-boundary-verdict]")).toHaveAttribute("data-select-boundary-verdict", "250", { timeout: 270000 });
  await expect(b.locator('[data-select-boundary-row="250"]')).toHaveAttribute("data-only", "14/3");
  await expect(b.locator('[data-select-boundary-row="375"]')).toHaveAttribute("data-only", "7/4");
  await expect(b.locator('[data-select-boundary-row="1000"]')).toHaveAttribute("data-only", "3/3");
});

test("reconsidering on top of selection loses at the tight budget and only trades spend for rescues at 1,000", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const r = p.locator("[data-priorcv] [data-select-reconsider]");
  await r.getByLabel("Reconsideration prediction").selectOption("large");
  await r.getByRole("button", { name: "▶ Selection, then reconsider, on 420 fresh seeds" }).click();
  await expect(r.locator("[data-select-reconsider-verdict]")).toHaveAttribute("data-select-reconsider-verdict", "large", { timeout: 270000 });
  await expect(r.locator('[data-select-reconsider-row="250"]')).toHaveAttribute("data-only", "3/50");
  await expect(r.locator('[data-select-reconsider-row="1000"]')).toHaveAttribute("data-only", "34/22");
  await expect(r.locator("[data-select-reconsider-verdict]")).toContainText("as you predicted");
  const pr = r.locator("[data-reconsider-price]");
  await pr.getByLabel("Reconsideration price prediction").selectOption("mid");
  await pr.getByRole("button", { name: "▶ Price failures for reconsidering" }).click();
  await expect(pr.locator("[data-reconsider-price-verdict]")).toHaveAttribute("data-reconsider-price-verdict", "mid");
  await expect(pr.locator("[data-reconsider-price-verdict]")).toHaveAttribute("data-break-even", "2.43");
});

test("selection in the other domains: nothing to rescue on the robot, a constant rule on road; every test of the rule in one table; the road follow-ups and the summary", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const d = p.locator("[data-priorcv] [data-select-domains]");
  await d.getByLabel("Domains prediction").selectOption("both");
  await d.getByRole("button", { name: "▶ Fit and test once on the robot and road delivery" }).click();
  await expect(d.locator("[data-select-domains-verdict]")).toHaveAttribute("data-select-domains-verdict", "one", { timeout: 270000 });
  await expect(d.locator('[data-select-domains-row="gripper"]')).toHaveAttribute("data-only", "0/0");
  await expect(d.locator('[data-select-domains-row="road"]')).toHaveAttribute("data-only", "27/0");
  const f = p.locator("[data-priorcv] [data-select-forest]");
  await f.getByLabel("Forest prediction").selectOption("shrinks");
  await f.getByRole("button", { name: "▶ Show every test of the rule" }).click();
  await expect(f.locator("[data-select-forest-verdict]")).toHaveAttribute("data-select-forest-verdict", "shrinks");
  await expect(f.locator("[data-select-forest-row]")).toHaveCount(15);
  await expect(f.locator('[data-select-forest-row="try2"]')).toHaveAttribute("data-share", "0.726");
  await expect(f.locator('[data-select-forest-row="fifth"]')).toHaveAttribute("data-share", "0.696");
  await expect(f.locator('[data-select-forest-row="sequential"]')).toHaveAttribute("data-share", "1");
  await expect(f.locator('[data-select-forest-row="powered"]')).toHaveAttribute("data-share", "0.824");
  await expect(f.locator('[data-select-forest-row="replication"]')).toHaveAttribute("data-share", "0.727");
  await expect(f.locator("[data-select-forest-pooled]")).toHaveAttribute("data-select-forest-pooled", "0.771|0.643|0.877");
  await expect(f.locator("[data-select-forest-verdict]")).toContainText("it is not a test anyone registered");
  await expect(f.locator("[data-select-forest-verdict]")).toContainText("left out of the pool");
  await expect(f.locator("[data-select-forest-verdict]")).toContainText("the replication's only just");
  const rd = p.locator("[data-priorcv] [data-select-road]");
  await rd.getByLabel("Road price prediction").selectOption("part");
  await rd.getByLabel("Road split prediction").selectOption("beats");
  await rd.getByRole("button", { name: "▶ Price the road prior and look for a split" }).click();
  await expect(rd.locator("[data-select-road-verdict]")).toHaveAttribute("data-select-road-verdict", "part|loses", { timeout: 120000 });
  await expect(rd.locator('[data-select-road-row="1"]')).toHaveAttribute("data-only", "27/0");
  await expect(rd.locator('[data-select-road-row="2"]')).toHaveAttribute("data-only", "23/0");
  await expect(rd.locator("[data-select-road-split]")).toHaveAttribute("data-headroom", "0");
  const sm = p.locator("[data-priorcv] [data-select-summary]");
  await expect(sm.locator("li")).toHaveCount(6);
  await sm.locator("li").nth(3).getByRole("button", { name: "go to block" }).click();
  await expect(p.locator("[data-select-boundary]").first()).toBeInViewport();
});

test("selection with one fallback: no switch point beats choosing once at the start", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const fb = p.locator("[data-priorcv] [data-select-fallback]");
  await fb.getByLabel("Fallback prediction").selectOption("helps");
  await fb.getByRole("button", { name: "▶ Selection with one fallback, 180 seeds, 2 budgets" }).click();
  await expect(fb.locator("[data-select-fallback-verdict]")).toHaveAttribute("data-select-fallback-verdict", "never", { timeout: 270000 });
  await expect(fb.locator("[data-select-fallback-verdict]")).toHaveAttribute("data-alone", "250:7/0,1000:3/8");
  await expect(fb.locator('[data-select-fallback-row="250-0.25"]')).toHaveAttribute("data-selected", "6/50");
});

test("splitting effort from the start: never fails at 1,000 but training spend never picks it", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  const ss = p.locator("[data-priorcv] [data-select-split]");
  await ss.getByLabel("Split-start prediction").selectOption("worse");
  await ss.getByRole("button", { name: "▶ Split from the start, 180 seeds, 2 budgets" }).click();
  await expect(ss.locator("[data-select-split-verdict]")).toHaveAttribute("data-select-split-verdict", "safer", { timeout: 270000 });
  await expect(ss.locator("[data-select-split-verdict]")).toHaveAttribute("data-big", "4|0");
  await expect(ss.locator("[data-select-split-verdict]")).toHaveAttribute("data-chosen", "250:0|0|0|0|0,1000:0|0|0|0|0");
  const pr = ss.locator("[data-price]");
  await pr.getByLabel("Failure price prediction").selectOption("high");
  await pr.getByRole("button", { name: "▶ Price failures at 1, 2, 5 and 10 budgets" }).click();
  await expect(pr.locator("[data-price-verdict]")).toHaveAttribute("data-price-verdict", "low");
  await expect(pr.locator("[data-price-verdict]")).toHaveAttribute("data-break-even", "2.51");
});

test("the findings record lists every portfolio experiment, filters by verdict and jumps to a block", async ({ page }) => {
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const f = page.locator("[data-findings]");
  await expect(f.locator("[data-findings-counts]")).toHaveAttribute("data-findings-counts", "41|16|10|11|4");
  await expect(f.locator("[data-finding]")).toHaveCount(41);
  await expect(f.locator("[data-findings-chance]")).toHaveAttribute("data-findings-chance", "67|22|3.35|13");
  await f.getByLabel("Findings filter").selectOption("gain");
  await expect(f.locator("[data-finding]")).toHaveCount(26);
  await f.getByLabel("Findings filter").selectOption("rest");
  await expect(f.locator("[data-finding]")).toHaveCount(15);
  await f.locator('[data-finding="regime"]').getByRole("button", { name: "go to block" }).click();
  await expect(page.locator("[data-regime]").first()).toBeInViewport();
  // the pre-registered tests alone, with their plans and both corrections
  await f.getByLabel("Findings filter").selectOption("prereg");
  const pre = f.locator("[data-findings-prereg]");
  await expect(pre).toHaveAttribute("data-findings-prereg", "17|14|13");
  await expect(pre.locator("[data-prereg-row]")).toHaveCount(17);
  await expect(f.locator("[data-finding]").first()).toBeHidden();
  await expect(pre.locator('[data-prereg-row="improved2"]')).toHaveAttribute("data-own", "fail");
  await expect(pre.locator('[data-prereg-row="powered"]')).toHaveAttribute("data-holm", "fail");
  await expect(pre).toHaveAttribute("data-within", "14");
  await expect(pre.locator('[data-prereg-row="improved2"]')).toHaveAttribute("data-within", "fail");
  const [md] = await Promise.all([page.waitForEvent("download"), pre.locator("[data-prereg-md]").click()]);
  expect(md.suggestedFilename()).toBe("preregistered-tests.md");
  const mdText = await (await md.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(mdText).toContain("14 pass their own rule; 14 pass within their sequence; 13 survive Holm over all tests.");
  const [csv] = await Promise.all([page.waitForEvent("download"), pre.locator("[data-prereg-csv]").click()]);
  expect(csv.suggestedFilename()).toBe("preregistered-tests.csv");
  const csvText = await (await csv.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(csvText.trim().split("\n")).toHaveLength(18);
  await pre.getByRole("button", { name: "go to block: improved rule at 350" }).click();
  await expect(page.locator("[data-select-improved4]").first()).toBeInViewport();
});

test("the planning lab's findings record covers CDCL settings and shrink rules and jumps to a block", async ({ page }) => {
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const f = page.locator('[data-findings="planning"]');
  await expect(f.locator("[data-findings-counts]")).toHaveAttribute("data-findings-counts", "26|6|10|5|5");
  await expect(f.locator("[data-finding]")).toHaveCount(26);
  await f.getByLabel("Findings filter").selectOption("gain");
  await expect(f.locator("[data-finding]")).toHaveCount(16);
  await f.getByLabel("Findings filter").selectOption("rest");
  await expect(f.locator("[data-finding]")).toHaveCount(10);
  const dl = page.waitForEvent("download");
  await f.getByRole("button", { name: "⤓ Export the record as CSV" }).click();
  expect((await dl).suggestedFilename()).toBe("findings-planning.csv");
  await f.getByText("How to read the record").click();
  await expect(f.locator("[data-findings-howto] li")).toHaveCount(5);
  await f.locator('[data-finding="bounds"]').getByRole("button", { name: "go to block" }).click();
  await expect(page.locator("[data-mas-bounds]").first()).toBeInViewport();
});

test("heuristic portfolio counted in work: the fixed goal-count search comes out ahead", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/meta-reasoning");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  const p = page.locator("[data-portfolio]");
  await p.getByLabel("Budget unit").selectOption("work");
  await p.getByLabel("Portfolio prediction").selectOption("fixed");
  await p.getByRole("button", { name: "▶ Run 5 controllers on 30 seeds" }).click();
  await expect(p.locator("[data-portfolio-verdict]")).toContainText("came out ahead, as you predicted", { timeout: 30000 });
  await expect(p.locator("[data-portfolio-alone]")).toContainText("A* · LM-cut 4/30");
  await expect(p.locator('[data-portfolio-row="cost"]')).toContainText("30 / 30");
  await expect(p.locator('[data-portfolio-trace="cost"]').getByRole("list", { name: "Cost-aware decisions" })).toBeVisible();
  const cv = p.locator("[data-priorcv]");
  await cv.getByRole("button", { name: "▶ Cross-validate the two priors (5 folds)" }).click();
  await expect(cv.locator('[data-priorcv-row="conditional"]')).toHaveAttribute("data-mean", "68.9", { timeout: 60000 });
  await expect(cv.locator('[data-priorcv-row="global"]')).toHaveAttribute("data-solved", "30");
  await expect(cv.locator("[data-priorcv-counts]")).toContainText("spent less on 7, more on 2");
  await cv.getByLabel("Pool neighbouring sizes").check();
  const three = cv.getByRole("button", { name: "▶ Cross-validate three priors (5 folds)" });
  await expect(three).toBeDisabled();
  await cv.getByLabel("Pooled prior prediction").selectOption("pooled");
  await three.click();
  await expect(cv.locator("[data-priorcv-verdict]")).toHaveAttribute("data-priorcv-verdict", "neither", { timeout: 90000 });
  await expect(cv.locator("[data-priorcv-verdict]")).toContainText("not what you predicted");
  await expect(cv.locator('[data-priorcv-row="pooled"]')).toHaveAttribute("data-diff", "-15.1±18.1");
  await expect(cv.locator("[data-priorcv-pooled-bins]")).toContainText("n = 22");
  await expect(cv.locator('[data-priorcv-row="conditional"]')).toHaveAttribute("data-boot", "-32.5..-1.3");
  await expect(cv.locator("[data-priorcv-verdict]")).toContainText("The two methods disagree");
  await cv.getByLabel("Prior seeds").selectOption("90");
  await three.click();
  await expect(cv.locator('[data-priorcv-row="conditional"]')).toHaveAttribute("data-diff", "-2.5±2.1", { timeout: 120000 });
  await expect(cv.locator("[data-priorcv-verdict]")).toHaveAttribute("data-priorcv-verdict", "conditional");
  await expect(cv.locator('[data-priorcv-row="global"]')).toContainText("/ 90");
  const rep = cv.locator("[data-priorrep]");
  await rep.getByLabel("Replication prediction").selectOption("2");
  await rep.getByRole("button", { name: "▶ Replicate (4 × 90 seeds)" }).click();
  await expect(rep.locator("[data-priorrep-verdict]")).toHaveAttribute("data-priorrep-verdict", "0", { timeout: 180000 });
  await expect(rep.locator("[data-priorrep-verdict]")).toContainText("does not replicate");
  await expect(rep.locator('[data-priorrep-row="original-blocks"]')).toHaveAttribute("data-clear", "1");
  await expect(rep.locator('[data-priorrep-row="other-domain-gripper"]')).toHaveAttribute("data-identical", "1");
  await rep.getByLabel("Prior feature").selectOption("lmcut-ff");
  await expect(rep.locator("[data-priorrep-plan]")).toBeVisible();
  const scr = rep.locator("[data-priorscreen]");
  await scr.getByLabel("Screen prediction").selectOption("0");
  await scr.getByRole("button", { name: "▶ Screen (3 × 90 seeds, searches alone)" }).click();
  await expect(scr.locator("[data-priorscreen-verdict]")).toHaveAttribute("data-priorscreen-verdict", "0", { timeout: 120000 });
  await expect(scr.locator("[data-priorscreen-verdict]")).toContainText("as you predicted");
  await expect(scr.locator('[data-priorscreen-row="gripper"]')).toHaveAttribute("data-verdict", "cannot-change");
  await expect(scr.locator("[data-priorscreen-verdict]")).toContainText("blocks would show 7 changed starts against 0 with folds");
  await scr.getByLabel("Screen all five features (the searches are measured once per domain and shared)").check();
  await scr.getByLabel("Screen prediction").selectOption("2");
  await scr.getByRole("button", { name: "▶ Screen (3 × 90 seeds, searches alone)" }).click();
  await expect(scr.locator("[data-priorscreen-verdict]")).toHaveAttribute("data-priorscreen-verdict", "2", { timeout: 120000 });
  await expect(scr.locator("[data-priorscreen-verdict]")).toContainText("Passing: ff-gc on blocks (6), ff on blocks (4)");
  await expect(scr.locator("[data-priorscreen-row]")).toHaveCount(15);
  const swp = cv.locator("[data-switchpoint]");
  await swp.getByLabel("Switch point prediction").selectOption("both");
  await swp.getByRole("button", { name: "▶ Switch points on 4 × 90 seeds" }).click();
  await expect(swp.locator("[data-switchpoint-verdict]")).toHaveAttribute("data-switchpoint-verdict", "learned", { timeout: 180000 });
  await expect(swp.locator("[data-switchpoint-verdict]")).toContainText("not what you predicted");
  await expect(swp.locator("[data-switchpoint-row]")).toHaveCount(4);
  const msw = cv.locator("[data-metasweep]");
  await msw.getByLabel("Meta sweep prediction").selectOption("free-only");
  await msw.getByRole("button", { name: "▶ Evaluation sweep on 4 × 90 seeds" }).click();
  await expect(msw.locator("[data-metasweep-verdict]")).toHaveAttribute("data-metasweep-verdict", "never", { timeout: 180000 });
  await expect(msw.locator("[data-metasweep-verdict]")).toHaveAttribute("data-free-losses", "3");
  await expect(msw.locator("[data-metasweep-row]")).toHaveCount(16);
  await expect(msw.locator('[data-metasweep-row="other-domain-road-10"]')).toHaveAttribute("data-break-even", "-28.19");
  const mgn = cv.locator("[data-margin]");
  await mgn.getByLabel("Switching margin prediction").selectOption("yes");
  await mgn.getByRole("button", { name: "▶ Switching margins on 4 × 90 seeds" }).click();
  await expect(mgn.locator("[data-margin-verdict]")).toHaveAttribute("data-margin-verdict", "no", { timeout: 180000 });
  await expect(mgn.locator("[data-margin-verdict]")).toHaveAttribute("data-stagnant-share", "99");
  await expect(mgn.locator('[data-margin-row="other-domain-road-4"]')).toHaveAttribute("data-diff", "131.8±14.5");
  const stg = cv.locator("[data-stagnation]");
  await stg.getByLabel("Stagnation prediction").selectOption("beats");
  await stg.getByRole("button", { name: "▶ Stagnation thresholds on 4 × 90 seeds" }).click();
  await expect(stg.locator("[data-stagnation-verdict]")).toHaveAttribute("data-stagnation-verdict", "partly", { timeout: 180000 });
  await expect(stg.locator("[data-stagnation-verdict]")).toHaveAttribute("data-shrunk", "road");
  await expect(stg.locator('[data-stagnation-row="other-domain-road-100"]')).toHaveAttribute("data-diff", "73.6±7.6");
  const cmb = cv.locator("[data-combined]");
  await cmb.getByLabel("Combined fixes prediction").selectOption("ties");
  await cmb.getByRole("button", { name: "▶ Both fixes on 4 × 90 seeds" }).click();
  await expect(cmb.locator("[data-combined-verdict]")).toHaveAttribute("data-combined-verdict", "loses", { timeout: 180000 });
  await expect(cmb.locator("[data-combined-verdict]")).toHaveAttribute("data-losers", "road");
  await expect(cmb.locator('[data-combined-row="other-domain-road-both"]')).toHaveAttribute("data-diff", "8.8±5.8");
  await expect(cmb.locator("[data-combined-break-even]")).toHaveAttribute("data-combined-break-even", "-7.58|7.24||-4.3");
  const est = cv.locator("[data-estimate]");
  await est.getByLabel("Remaining-cost estimate prediction").selectOption("beats");
  await est.getByRole("button", { name: "▶ Shrinkage estimates on 4 × 90 seeds" }).click();
  await expect(est.locator("[data-estimate-verdict]")).toHaveAttribute("data-estimate-verdict", "loses", { timeout: 180000 });
  await expect(est.locator("[data-estimate-verdict]")).toHaveAttribute("data-losers", "blocks|blocks-fresh|road");
  await expect(est.locator("[data-estimate-verdict]")).toHaveAttribute("data-k4-switches", "0|0|0|0");
  await expect(est.locator("[data-estimate-verdict]")).toContainText("never switches at all");
  await expect(est.locator('[data-estimate-row="other-domain-road-shrink-1"]')).toHaveAttribute("data-diff", "95.9±12.2");
  const spl = cv.locator("[data-split]");
  await spl.getByLabel("Split budget prediction").selectOption("beats");
  await spl.getByRole("button", { name: "▶ Split budgets on 4 × 90 seeds" }).click();
  await expect(spl.locator("[data-split-verdict]")).toHaveAttribute("data-split-verdict", "loses", { timeout: 180000 });
  await expect(spl.locator("[data-split-verdict]")).toHaveAttribute("data-losers", "blocks|blocks-fresh|road");
  await expect(spl.locator("[data-split-verdict]")).toHaveAttribute("data-free-losers", "4");
  await expect(spl.locator('[data-split-row="other-domain-road-split-free"]')).toHaveAttribute("data-diff", "110.3±48.2");
  await expect(rep.locator("[data-priorrep-result]")).toHaveCount(0);
  await rep.getByLabel("Replication prediction").selectOption("0");
  await rep.getByRole("button", { name: "▶ Replicate (4 × 90 seeds)" }).click();
  await expect(rep.locator("[data-priorrep-verdict]")).toHaveAttribute("data-priorrep-verdict", "0", { timeout: 180000 });
  await expect(rep.locator("[data-priorrep-verdict]")).toContainText("0 of 4 runs clear — as you predicted.");
  await expect(rep.locator('[data-priorrep-row="original-blocks"]')).toHaveAttribute("data-identical", "1");
  await expect(rep.locator('[data-priorrep-row="fresh-seeds-blocks"]')).toHaveAttribute("data-identical", "0");
});

for (const theme of ["dark", "light"] as const) {
  test(`Recharts charts open their tooltips from the keyboard, in text colours (${theme} theme)`, async ({ page }) => {
    await page.addInitScript((th) => localStorage.setItem("rl-settings", JSON.stringify({ state: { lang: "en", theme: th }, version: 0 })), theme);
    let charts = 0;
    for (const route of ["/decision", "/reinforcement", "/mdp"]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      const surfaces = page.locator(".recharts-wrapper svg.recharts-surface[tabindex='0']");
      await expect(surfaces.first()).toBeVisible();
      const n = await surfaces.count();
      for (let i = 0; i < n; i++) {
        const wrapper = page.locator(".recharts-wrapper").filter({ has: page.locator("svg.recharts-surface[tabindex='0']") }).nth(i);
        // each chart is named, and its description says how to read it from the keyboard
        await expect(surfaces.nth(i)).toHaveAccessibleName(/\w/);
        await expect(surfaces.nth(i).locator("desc").first()).toHaveText(/arrow keys/);
        await surfaces.nth(i).focus();
        await page.keyboard.press("ArrowRight");
        const tip = wrapper.locator(".recharts-tooltip-wrapper");
        await expect(tip).toBeVisible();
        await expect(tip.locator(".recharts-tooltip-item").first()).toBeVisible();
        // the words wear the text token, not their series colour
        const [item, text] = await tip.locator(".recharts-tooltip-item").first().evaluate((el) => {
          const probe = document.createElement("span");
          probe.style.color = "var(--text)";
          document.body.appendChild(probe);
          const want = getComputedStyle(probe).color;
          probe.remove();
          return [getComputedStyle(el).color, want];
        });
        expect(item).toBe(text);
        charts++;
      }
    }
    expect(charts).toBeGreaterThanOrEqual(4);
  });
}

test("hand-drawn charts keep 11-pixel labels on a phone, thin their ticks, and the decision tree scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const ni = page.locator("[data-planinferior]");
  await ni.getByLabel("Non-inferiority problem").selectOption("road-5");
  const sp = ni.locator("[data-planspread]");
  await sp.getByLabel("Pilot spread prediction").selectOption("wide");
  await sp.getByRole("button", { name: "▶ Six disjoint 30-instance pilots" }).click();
  await expect(sp.locator("[data-planspread-result]")).toHaveAttribute("data-range", "0.231", { timeout: 60000 });
  const chart = sp.locator("[data-spread-chart]");
  // every label renders at 11 px or more (an SVG text box is about 1.2 em tall), and no two tick labels overlap
  await expect
    .poll(async () => Math.min(...(await chart.locator("text").evaluateAll((ts) => ts.map((t) => t.getBoundingClientRect().height)))))
    .toBeGreaterThanOrEqual(12.5);
  const ticks = await chart.locator("[data-spread-tick]").evaluateAll((ts) => ts.map((t) => t.getBoundingClientRect()).map((r) => [r.left, r.right]));
  expect(ticks.length).toBeGreaterThanOrEqual(3);
  for (let i = 1; i < ticks.length; i++) expect(ticks[i][0]).toBeGreaterThan(ticks[i - 1][1]);
  const box = (await chart.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // the decision tree keeps its width and scrolls inside its own focusable region instead of shrinking its labels
  await page.goto("/decision");
  const tree = page.getByRole("region", { name: /Decision tree/ });
  await expect(tree).toBeVisible();
  const [sw, cw] = await tree.evaluate((el) => [el.scrollWidth, el.clientWidth]);
  expect(sw).toBeGreaterThan(cw);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const h = await tree.locator("svg text").first().evaluate((t) => t.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(12);
});

test("the planning lab's SVG charts fit a phone screen and keep their lines apart under forced colours", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planning");
  await page.locator('[data-ready="1"]').first().waitFor({ state: "attached" });
  const pc = page.locator("[data-pilot-check]");
  await pc.getByLabel("Pilot size prediction").selectOption("closer");
  await pc.getByRole("button", { name: "▶ Power curves with 30-, 60- and 90-instance pilots" }).click();
  const chart = pc.locator("[data-pilot-chart]");
  await expect(chart).toBeVisible({ timeout: 30000 });
  const box = (await chart.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // the tooltip of the last ratio opens to the left and stays on screen
  await pc.locator('[data-pilot-point="6"]').focus();
  const tip = (await pc.locator('[data-pilot-tip="6"]').boundingBox())!;
  expect(tip.x).toBeGreaterThanOrEqual(0);
  expect(tip.x + tip.width).toBeLessThanOrEqual(390);
  // under forced colours every line becomes one system colour, so dashes and marker shapes carry the identity
  await page.emulateMedia({ forcedColors: "active" });
  const dashes = await pc.locator("[data-pilot-line]").evaluateAll((ls) => ls.map((l) => l.getAttribute("stroke-dasharray") ?? "solid"));
  expect(dashes).toEqual(["solid", "6 3", "2 3"]);
  await expect(chart.locator("circle")).toHaveCount(7);
  await expect(chart.locator("rect[width='7']")).toHaveCount(7);
  await expect(pc.locator("[data-pilot-legend] svg line[stroke-dasharray]")).toHaveCount(2);
  // on a phone the tick labels grow to 11 px and thin out so neighbours never touch
  const ticks = await pc.locator("[data-pilot-tick]").evaluateAll((ts) => ts.map((t) => t.getBoundingClientRect()).map((r) => [r.left, r.right, r.height]));
  expect(ticks.length).toBeLessThan(7);
  for (let i = 1; i < ticks.length; i++) expect(ticks[i][0]).toBeGreaterThan(ticks[i - 1][1]);
  for (const t of ticks) expect(t[2]).toBeGreaterThanOrEqual(12.5);
});

test("the walkthrough page prints without the site chrome, with the ledger's full table and the light palette", async ({ page }) => {
  await page.goto("/meta-reasoning/study");
  await expect(page.locator("[data-study-page]")).toBeVisible();
  await expect(page.locator("[data-ledger-print]")).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("header").first()).toBeHidden();
  await expect(page.locator("aside").first()).toBeHidden();
  await expect(page.locator("[data-study-toc]")).toBeHidden();
  await expect(page.locator("[data-study-md]").first()).toBeHidden();
  await expect(page.locator("[data-ledger-print]")).toBeVisible();
  await expect(page.locator('[data-ledger-table="print"] tbody tr')).toHaveCount(33);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("[data-study-toc]")).toBeVisible();
});

test("the selection study on one page: the planned tests, the checks, and a link back to the walkthrough", async ({ page }) => {
  await page.goto("/meta-reasoning/study");
  await page.locator("[data-study-summary-link]").click();
  await expect(page).toHaveURL(/\/meta-reasoning\/study\/summary$/);
  const s = page.locator("[data-study-summary]");
  await expect(s).toHaveAttribute("data-study-summary", "17|14|33|0");
  await expect(s.locator("[data-summary-row]")).toHaveCount(17);
  await expect(s.locator("[data-summary-alpha]")).toHaveAttribute("data-summary-alpha", "55|12|16");
  await expect(s.locator("[data-summary-checks]")).toHaveAttribute("data-summary-checks", "0.6|0.69|0.14");
  await expect(s.locator("[data-summary-glossary]")).toHaveAttribute("data-summary-glossary", "9");
  await expect(s.locator("[data-summary-term]")).toHaveCount(9);
  const dl = page.waitForEvent("download");
  await page.locator("[data-summary-md]").click();
  expect((await dl).suggestedFilename()).toBe("selection-study-summary.md");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("[data-summary-print]")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("link", { name: "The full walkthrough →" }).click();
  await expect(page.locator("[data-study-page]")).toBeVisible();
});

test("the cliff walk compares SARSA with Q-learning after a prediction", async ({ page }) => {
  await page.goto("/reinforcement");
  await page.getByRole("button", { name: "Cliff: SARSA vs Q-learning" }).click();
  const cliff = page.locator("[data-cliff]");
  await expect(cliff).toHaveAttribute("data-cliff", "q:-27.3|90|9;sarsa:-17.3|31|13");
  await expect(cliff.locator("[data-cliff-results]")).toHaveCount(0);
  await cliff.getByRole("button", { name: "SARSA", exact: true }).click();
  await cliff.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(cliff.getByText(/^Correct\./)).toBeVisible();
  const res = cliff.locator("[data-cliff-results]");
  await expect(res.getByRole("img", { name: "Q-learning's greedy path: 9 steps, along the edge" })).toBeVisible();
  await expect(res.getByRole("img", { name: "SARSA's greedy path: 13 steps, away from the edge" })).toBeVisible();
  await expect(res.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Reward per episode while exploring");
  const rows = res.locator("[data-cliff-table] tbody tr");
  await expect(rows.nth(0)).toHaveText(/Q-learning\s*-27\.3\s*90\s*9 steps/);
  await expect(rows.nth(1)).toHaveText(/SARSA\s*-17\.3\s*31\s*13 steps/);
  await expect(rows.nth(2)).toHaveText(/Expected SARSA\s*-20\.5\s*29\s*11 steps/);

  // the sweep over ε marks the best method per row
  const sweep = cliff.locator("[data-cliff-sweep]");
  await expect(sweep).toHaveAttribute("data-cliff-sweep", "-9.0|-9.0|-9.0;-16.2|-15.6|-14.3;-27.3|-17.3|-20.5;-39.7|-36.7|-20.5");
  await expect(sweep.locator('[data-cliff-sweep-row="0.2"] td').nth(3)).toHaveText("-20.5 ★");

  // another ε reruns all three; ε falling to 0 explains why SARSA keeps its long path
  await cliff.getByLabel("Exploration ε").selectOption("0");
  await expect(res).toHaveAttribute("data-cliff-results", "0|0");
  await expect(rows.nth(0)).toHaveText(/Q-learning\s*-9\.0\s*7\s*9 steps/);
  await cliff.getByLabel("Exploration ε").selectOption("0.1");
  await cliff.getByLabel("ε falls to 0 over the episodes").check();
  await expect(res).toHaveAttribute("data-cliff-results", "0.1|1");
  await expect(rows.nth(1)).toHaveText(/SARSA\s*-13\.2\s*25\s*13 steps/);
  await expect(res.locator("[data-cliff-decay-note]")).toContainText("SARSA's greedy path is still 13 steps after 500 episodes");

  // the value grids: Q-learning's values along the edge count the steps left
  await cliff.getByLabel("ε falls to 0 over the episodes").uncheck();
  await res.getByRole("button", { name: "Values max Q(s, a)" }).click();
  await expect(res.getByRole("button", { name: "Values max Q(s, a)" })).toHaveAttribute("aria-pressed", "true");
  const values = res.locator("[data-cliff-valueview]");
  await expect(values.getByRole("img", { name: "Q-learning: the best action value in each cell" })).toHaveAttribute("data-cliff-values", "-8,-7,-6,-5,-4,-3,-2,-1");
  await expect(values.getByRole("img", { name: "SARSA: the best action value in each cell", exact: true })).toBeVisible();

  // the replay steps through the last training episode, update by update
  const replay = res.locator("[data-cliff-replay]");
  await expect(replay).toHaveAttribute("data-cliff-replay", /^q\|1\|\d+$/);
  await replay.getByRole("button", { name: "SARSA", exact: true }).click();
  await expect(replay).toHaveAttribute("data-cliff-replay", /^sarsa\|1\|\d+$/);
  await replay.getByRole("button", { name: "Next update ▶" }).click();
  await expect(replay).toHaveAttribute("data-cliff-replay", /^sarsa\|2\|\d+$/);
  const total = Number((await replay.getAttribute("data-cliff-replay"))!.split("|")[2]);
  await replay.getByLabel("Update number").fill(String(total));
  await expect(replay.getByText("(terminal: r alone)")).toBeVisible();

  // n-step SARSA, behind its own prediction
  const ns = cliff.locator("[data-cliff-nstep]");
  await expect(ns.locator("[data-cliff-nstep-table]")).toHaveCount(0);
  await ns.getByRole("button", { name: "n = 2", exact: true }).click();
  await ns.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ns.getByText(/^Correct\./)).toBeVisible();
  await expect(ns.locator("[data-cliff-nstep-table]")).toHaveAttribute("data-cliff-nstep-table", "1:-55.0|-17.3|31;2:-46.3|-21.9|38;4:-60.9|-41.4|51;8:-106.8|-20.8|52");
});

test("SARSA(λ) on the cliff: traces speed learning, and accumulating traces with a large step size collapse", async ({ page }) => {
  await page.goto("/reinforcement");
  await page.getByRole("button", { name: "Cliff: SARSA vs Q-learning" }).click();
  const cliff = page.locator("[data-cliff]");
  await cliff.getByRole("button", { name: "SARSA", exact: true }).click();
  await cliff.getByRole("button", { name: "Commit & reveal" }).click();
  const lam = cliff.locator("[data-cliff-lambda]");
  await expect(lam.locator("[data-cliff-lambda-table]")).toHaveCount(0);
  await lam.getByRole("button", { name: "It keeps falling off the cliff and rarely learns a route" }).click();
  await lam.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lam.getByText(/^Correct\./)).toBeVisible();
  const table = lam.locator("[data-cliff-lambda-table]");
  await expect(table).toHaveAttribute("data-cliff-lambda-table", "0:46.5|10|-56.0|-20.0|35.9;0.5:36|10|-51.7|-20.0|30.4;0.8:34|10|-51.5|-19.1|31.3;0.9:31|10|-55.3|-25.0|37.8;0.95:34.5|10|-57.5|-26.9|47.3");
  await expect(lam.locator("[data-cliff-lambda-note]")).toContainText("Fastest here: λ = 0.9 (median episode 31, against 46.5 for one-step SARSA)");
  await expect(lam.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Reward per episode while learning, by λ");
  await lam.getByLabel("Traces").selectOption("accumulating");
  await expect(table).toHaveAttribute("data-cliff-lambda-table", /;0\.95:never\|2\|-96\.6\|-96\.4\|456\.7$/);
  await lam.getByLabel("Step size α").selectOption("0.2");
  await expect(table).toHaveAttribute("data-cliff-lambda-table", /^0:78\.5\|10\|.*;0\.95:51\.5\|10\|-79\.7\|-24\.9\|65\.0$/);
});

test("the maximisation-bias example compares Q-learning with Double Q-learning after a prediction", async ({ page }) => {
  await page.goto("/reinforcement");
  await page.getByRole("button", { name: "Maximisation bias: Double Q-learning" }).click();
  const mb = page.locator("[data-maxbias]");
  await expect(mb).toHaveAttribute("data-maxbias", "94.7%|51.1%");
  await expect(mb.locator("[data-maxbias-results]")).toHaveCount(0);
  await mb.getByRole("button", { name: "Most of the time" }).click();
  await mb.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(mb.getByText(/^Correct\./)).toBeVisible();
  await expect(mb.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Share of runs going left from A");
  await expect(mb.locator("[data-maxbias-table]")).toHaveAttribute("data-maxbias-table", "94.7%|12.2%|-0.026;51.1%|7.1%|-0.039");

  // with 50 actions at B the bias is stronger still
  await mb.getByLabel("Actions at B").selectOption("50");
  await expect(mb.locator("[data-maxbias-results]")).toHaveAttribute("data-maxbias-results", "50");
  await expect(mb.locator("[data-maxbias-table]")).toHaveAttribute("data-maxbias-table", /^97\.1%\|8\d\.\d%\|[-\d.]+;51\.1%\|/);
});

test("the bandit lab runs Thompson sampling beside UCB1 and shows its posteriors", async ({ page }) => {
  await page.goto("/reinforcement");
  const th = page.locator("[data-thompson]");
  await th.getByRole("button", { name: "No, slightly more" }).click();
  await th.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(th.getByText(/^Correct\./)).toBeVisible();
  await expect(th.locator("[data-thompson-regret]")).toHaveAttribute("data-thompson-regret", "42.8|93.7|112.6|104.2");
  const post = th.locator("[data-thompson-post]");
  await expect(post).toHaveAttribute("data-thompson-post", /^-?\d+\.\d\d±\d\.\d\d(\|-?\d+\.\d\d±\d\.\d\d){3}$/);
  // the best arm (μ = 0.9) has been pulled most, so its posterior is the narrowest
  const sds = ((await post.getAttribute("data-thompson-post")) ?? "").split("|").map((x) => Number(x.split("±")[1]));
  expect(Math.min(...sds)).toBe(sds[2]);
  await expect(th.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Thompson sampling's posteriors");
});

test("the Search Lab runs beam search at several widths and compares it with A*", async ({ page }) => {
  await page.goto("/search");
  const bs = page.locator("[data-beam]");
  await bs.getByRole("button", { name: "No, sometimes it finds a dearer path" }).click();
  await bs.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(bs.getByText(/^Correct\./)).toBeVisible();
  await expect(bs.locator("[data-beam-run]")).toHaveAttribute("data-beam-run", /^49\|\d+\|\d+$/);
  await bs.getByLabel("beam width k").selectOption("8");
  await expect(bs.locator("[data-beam-run]")).toHaveAttribute("data-beam-run", /^23\|\d+\|\d+$/);
  await bs.getByRole("combobox", { name: "Grid" }).selectOption("maze");
  await bs.getByLabel("beam width k").selectOption("1");
  await expect(bs.locator("[data-beam-run]")).toHaveAttribute("data-beam-run", "none|27");
  await expect(bs.locator("[data-beam-run]")).toContainText("no path found after expanding 27 nodes");
  await expect(bs.locator("[data-beam-table]")).toHaveAttribute("data-beam-table", "x,37,27,25,25|23,23,23,23,49|33,47,23,23,23|17,17,17,17,17");
});

test("the Search Lab sweeps weighted A* over w and keeps every cost within w times the optimum", async ({ page }) => {
  await page.goto("/search");
  const wa = page.locator("[data-wastar]");
  await wa.getByRole("button", { name: "Far fewer nodes, but a path more than twice as expensive" }).click();
  await wa.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(wa.getByText(/^Correct\./)).toBeVisible();
  await expect(wa.locator("[data-wastar-table]")).toHaveAttribute("data-wastar-table", "1:93/23|1.25:47/23|1.5:48/23|2:44/23|3:51/23|5:17/49|g:17/49");
  await expect(wa.locator("[data-wastar-table]")).toContainText("5 × 23 = 115");
  await wa.getByLabel("Grid").selectOption("maze");
  await expect(wa.locator("[data-wastar-table]")).toHaveAttribute("data-wastar-table", "1:102/25|1.25:75/25|1.5:81/25|2:69/29|3:69/29|5:69/29|g:63/33");
  await expect(wa.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Weighted A* against plain A*");
});

test("the Intelligent Agent Lab compares the four architectures on 30 seeded grids and against slip probability", async ({ page }) => {
  await page.goto("/agents");
  const lab = page.locator("[data-agent-batchlab]");
  await lab.getByRole("button", { name: "Fewer than a third" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).nth(0).click();
  await expect(lab.getByText(/^Correct\. Fewer than a third/)).toBeVisible();
  await expect(lab.locator("[data-agent-batch]")).toHaveAttribute("data-agent-batch", "17/-44.6,25/-37.8,30/-16.3,30/-10.7|8/-77.2,24/-66.2,30/-40.7,30/-24.9|18/-61.8,24/-55.1,30/-20.2,30/-15.8|11/-89.9,23/-76.5,30/-50.4,30/-41.4", { timeout: 20000 });
  await lab.getByRole("button", { name: "The goal-based agent" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).nth(1).click();
  await expect(lab.getByText(/^Correct\. The goal-based agent/)).toBeVisible();
  await expect(lab.locator("[data-agent-slip]")).toHaveAttribute("data-agent-slip", "8,24,30,30|8,23,30,30|11,23,30,30|9,16,30,30|9,19,27,26", { timeout: 20000 });
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Mean reward against slip probability");
});

test("the Intelligent Agent Lab localises a robot with a histogram filter: a belief state over the corridor", async ({ page }) => {
  await page.goto("/agents");
  const lo = page.locator("[data-localize]");
  await expect(lo.locator("[data-localize-step]")).toHaveCount(0);
  await lo.getByRole("button", { name: "about 0.190" }).click();
  await lo.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lo.getByText(/^Correct\./)).toBeVisible();
  const step = lo.locator("[data-localize-step]");
  await expect(step).toHaveAttribute("data-localize-step", "1|7|.|1+2+4+5+7+8+9+10+12|0.10");
  await expect(step).toContainText("9 cells tie as most likely");
  await lo.getByRole("slider", { name: "step t", exact: true }).fill("15");
  await expect(step).toHaveAttribute("data-localize-step", "15|10|D|11|0.70");
  await expect(step).toContainText("Its most likely cell is 11, with belief 0.70, the right one");
  await lo.getByLabel("Run (seed)").selectOption("3");
  await lo.getByRole("slider", { name: "step t", exact: true }).fill("20");
  await expect(step).toHaveAttribute("data-localize-step", "20|2|D|3|0.87");
  await expect(lo.locator("[data-localize-bars]")).toHaveCount(2);
  await expect(lo.locator("[data-localize-accuracy]")).toHaveAttribute("data-localize-accuracy", "0.145|0.405|0.765");
  await expect(lo.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("How often the most likely cell is the true one");
});

test("the Constraint Satisfaction Lab compares hill climbing, min-conflicts and simulated annealing on n-queens", async ({ page }) => {
  await page.goto("/constraints");
  const ls = page.locator("[data-local]");
  await ls.getByRole("button", { name: "Only a few (under 6)" }).click();
  await ls.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ls.getByText(/^Correct\./)).toBeVisible();
  await expect(ls.locator("[data-local-runs]")).toHaveAttribute("data-local-runs", /^stuck\|(\d+|no)\|164$/);
  await expect(ls.locator("[data-local-runs]")).toContainText("stuck at a local minimum after 3 steps, 2 attacking pairs");
  await expect(ls.locator("[data-anneal-trace]")).toHaveAttribute("data-anneal-trace", /^2:0\|0:1\|0:1\|-1:1\|0:1\|-3:1/);
  await expect(ls.locator("[data-anneal-trace] tbody tr").first()).toContainText("1.980");
  await expect(ls.locator("[data-local-solved]")).toHaveAttribute("data-local-solved", "4|26|24");
  await expect(ls.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Share of seeds solved by step budget");
  await ls.getByLabel("queens n").selectOption("16");
  await expect(ls.locator("[data-local-solved]")).toHaveAttribute("data-local-solved", "2|30|3");
  await ls.getByLabel("seed").fill("7");
  await expect(ls.locator("[data-local-runs] [role='img']")).toHaveCount(3);
});

test("the Constraint Satisfaction Lab solves tree-structured problems without backtracking and compares cutset conditioning", async ({ page }) => {
  await page.goto("/constraints");
  const tree = page.locator("[data-tree]");
  await tree.getByRole("button", { name: "Never", exact: true }).click();
  await tree.getByRole("button", { name: "Commit & reveal" }).nth(0).click();
  await expect(tree.getByText(/^Correct\. Never/)).toBeVisible();
  await expect(tree.locator("[data-tree-domains]")).toHaveAttribute("data-tree-domains", "4|4|4|4");
  await tree.getByLabel("tree algorithm steps").fill("3");
  await expect(tree.locator("[data-tree-domains]")).toHaveAttribute("data-tree-domains", "1|2|3|4");
  await tree.getByLabel("tree algorithm steps").fill("7");
  await expect(tree.locator("[data-tree-total]")).toHaveAttribute("data-tree-total", "41|0");
  await tree.getByLabel("Problem").selectOption("australia");
  await expect(tree.locator("[data-tree-cycle]")).toHaveAttribute("data-tree-cycle", "NT-WA-SA");
  await tree.getByLabel("Problem").selectOption("noSA");
  await tree.getByLabel("tree algorithm steps").fill("10");
  await expect(tree.locator("[data-tree-step]")).toContainText("Assign T = red");

  const cut = page.locator("[data-cutset]");
  await cut.getByRole("button", { name: "Only for some variable orders" }).click();
  await cut.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(cut.getByText(/^Correct\./)).toBeVisible();
  await expect(cut.locator("[data-cutset-table]")).toHaveAttribute("data-cutset-table", "3:15/33:14-16-179/33-34:1106|2:10/22:10-26-84/22-22:2856");
});

test("the Bayesian Lab learns network tables from sampled cases, by maximum likelihood and with Laplace smoothing", async ({ page }) => {
  await page.goto("/bayesian");
  const lc = page.locator("[data-learn-cpt]");
  await expect(lc.locator("[data-learn-counts]")).toHaveCount(0);
  await lc.getByRole("button", { name: "Laplace with 10; about the same with 3,000" }).click();
  await lc.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lc.getByText(/^Correct\./)).toBeVisible();
  await expect(lc.locator("[data-learn-counts]")).toHaveAttribute("data-learn-counts", "75/100,16/25,62/75,16/25,20/75,3/15,6/7,0/49,7/29,8/84,10/16");
  const curve = lc.locator("[data-learn-curve]");
  await expect(curve).toHaveAttribute("data-learn-curve", "10:0.1877/0.1311/20 30:0.1267/0.0953/20 100:0.0655/0.0579/6 300:0.0329/0.0320/0 1000:0.0185/0.0182/0 3000:0.0110/0.0109/0");
  await expect(lc.locator("[data-learn-note]")).toContainText("With 300 cases or more, no seed's ML tables call a possible case impossible");
  await expect(lc.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Error of the learned tables against the number of cases");
  await lc.getByLabel("Cases").selectOption("10");
  await expect(lc.locator("[data-learn-counts]")).toHaveAttribute("data-learn-counts", /^\d+\/10,/);
  await lc.getByLabel("Network").selectOption("burglary");
  await expect(lc).toHaveAttribute("data-learn-cpt", "burglary");
  await expect(lc.locator("[data-learn-note]")).toContainText("Even with 3,000 cases, 19 of 20 seeds' ML tables call a possible case impossible");
});

test("the Bayesian Lab runs a particle filter beside the exact filter, with its error by number of particles", async ({ page }) => {
  await page.goto("/bayesian");
  const pf = page.locator("[data-pf]");
  await expect(pf.locator("[data-pf-run]")).toHaveCount(0);
  await pf.getByRole("button", { name: "About 3 times smaller" }).click();
  await pf.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(pf.getByText(/^Correct\./)).toBeVisible();
  await expect(pf.locator("[data-pf-run]")).toHaveAttribute("data-pf-run", "0.106|0.568|0.857|0.521|0.267|0.710|0.361|0.173|0.123|0.089");
  await expect(pf.locator("[data-pf-run] tbody tr").first()).toContainText("0.083");
  await expect(pf.locator("[data-pf-errors]")).toHaveAttribute("data-pf-errors", "0.147|0.0778|0.0372|0.0201|0.0129");
  await expect(pf.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Particle filter error by number of particles");
  await pf.getByLabel("particles N").selectOption("10");
  await expect(pf.locator("[data-pf-run] tbody tr").first()).toContainText("/ 10");
  const err10 = Number(await pf.locator("[data-pf-err]").getAttribute("data-pf-err"));
  await pf.getByLabel("particles N").selectOption("1000");
  await expect(pf.locator("[data-pf-run] tbody tr").first()).toContainText("/ 1000");
  const err1000 = Number(await pf.locator("[data-pf-err]").getAttribute("data-pf-err"));
  expect(err1000).toBeLessThan(err10);
  await pf.getByLabel("seed").fill("2");
  await expect(pf.locator("[data-pf-run]")).not.toHaveAttribute("data-pf-run", "0.106|0.568|0.857|0.521|0.267|0.710|0.361|0.173|0.123|0.089");
});

test("the Bayesian Lab filters a hidden Markov model hour by hour and shows the belief drifting without checks", async ({ page }) => {
  await page.goto("/bayesian");
  const hmm = page.locator("[data-hmm]");
  await expect(hmm.locator("[data-hmm-seq]")).toHaveAttribute("data-hmm-seq", "0110010000");
  await hmm.getByRole("button", { name: "Yes, above one half" }).click();
  await hmm.getByRole("button", { name: "Commit & reveal" }).nth(0).click();
  await expect(hmm.getByText(/^Correct\./)).toBeVisible();
  await expect(hmm.locator("[data-hmm-step]")).toHaveAttribute("data-hmm-step", "2|0.158|0.179|0.530");
  await expect(hmm.locator("[data-hmm-beliefs]")).toHaveAttribute("data-hmm-beliefs", "0.083|0.530|0.842|0.497|0.265|0.706|0.394|0.211|0.128|0.094");
  await hmm.getByRole("button", { name: "hour 2: fail" }).click();
  await expect(hmm.locator("[data-hmm-seq]")).toHaveAttribute("data-hmm-seq", "0-10010000");
  await expect(hmm.locator("[data-hmm-step]")).toContainText("nothing observed, so the belief is the prediction: P(Faulty) = 0.158");
  await hmm.getByRole("button", { name: "add fail" }).click();
  await expect(hmm.locator("[data-hmm-seq]")).toHaveAttribute("data-hmm-seq", "0-100100001");

  await hmm.getByRole("button", { name: "It settles at 1/3" }).click();
  await hmm.getByRole("button", { name: "Commit & reveal" }).nth(1).click();
  await expect(hmm.getByText(/^Correct\. It settles/)).toBeVisible();
  await expect(hmm.locator("[data-hmm-drift]")).toHaveAttribute("data-hmm-drift", "0.333|9");
  await expect(hmm.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Belief that the machine is faulty, hour by hour");
  await hmm.getByLabel("P(stays Faulty)").fill("0.5");
  await expect(hmm.locator("[data-hmm-drift]")).toHaveAttribute("data-hmm-drift", "0.167|3");
});

test("the Logic Lab shows the satisfiability phase transition of random 3-SAT, with DPLL's work peaking near the crossover", async ({ page }) => {
  await page.goto("/logic");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByRole("button", { name: "DPLL on clauses (CNF)" }).click();
  const ph = page.locator("[data-sat-phase]");
  await expect(ph.locator("[data-sat-phase-table]")).toHaveCount(0);
  await ph.getByRole("button", { name: "4.5: near where about half the problems are satisfiable" }).click();
  await ph.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ph.getByText(/^Correct\./)).toBeVisible();
  await expect(ph.locator("[data-sat-phase-table]")).toHaveAttribute("data-sat-phase-table", "20:30/7.5,30/7,30/6.5,30/7,29/9,16/11,8/12,3/11,0/10,0/10,0/8;40:30/15,30/12,30/12,30/10.5,23/22,10/33,2/26,1/22,0/16,0/16,0/15;60:30/20.5,30/18.5,30/15.5,30/17.5,27/57.5,7/76,1/53,0/46,0/38,0/28,0/24");
  await expect(ph.locator("[data-sat-phase-note]")).toContainText("The hardest ratio is 5 for n = 20, 4.5 for n = 40, 4.5 for n = 60");
  const charts = ph.locator("svg.recharts-surface[tabindex='0']");
  await expect(charts).toHaveCount(2);
  await expect(charts.nth(0)).toHaveAccessibleName("Share of satisfiable problems by clause-to-variable ratio");
  await expect(charts.nth(1)).toHaveAccessibleName("DPLL decisions by clause-to-variable ratio");
});

test("the Logic Lab runs WalkSAT on the phase-transition formulas: noise escapes local minima, and failure proves nothing", async ({ page }) => {
  await page.goto("/logic");
  await page.locator('[data-ready="1"]').waitFor({ state: "attached" });
  await page.getByRole("button", { name: "DPLL on clauses (CNF)" }).click();
  const ws = page.locator("[data-walksat]");
  await expect(ws.locator("[data-walk-table]")).toHaveCount(0);
  await ws.getByRole("button", { name: "About 10: without noise it often gets stuck" }).click();
  await ws.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ws.getByText(/^Correct\./)).toBeVisible();
  await expect(ws.locator("[data-walk-table]")).toHaveAttribute("data-walk-table", "2:30|30,30,30,30;2.5:30|27,30,30,30;3:30|23,30,30,30;3.5:30|14,30,30,30;4:23|10,23,23,23;4.5:10|0,9,10,10;5:2|0,2,2,2;5.5:1|0,1,1,1;6:0|0,0,0,0;6.5:0|0,0,0,0;7:0|0,0,0,0");
  await expect(ws.locator("[data-walk-note]")).toContainText("Of the 156 satisfiable formulas, greedy WalkSAT (p = 0) misses 52; with p = 0.2 it misses 1");
  const run = ws.locator("[data-walk-run]");
  await expect(run).toHaveAttribute("data-walk-run", "4.5|1|0.5|394|sat");
  await expect(run).toContainText("WalkSAT found a model of these 180 clauses after 394 flips");
  await run.getByLabel("m / n").selectOption("6");
  await expect(run).toHaveAttribute("data-walk-run", "6|1|0.5|no|unsat");
  await expect(run).toContainText("DPLL says this formula is unsatisfiable");
  await run.getByLabel("m / n").selectOption("4");
  await run.getByLabel("noise").selectOption("0");
  await run.getByLabel("formula (seed)").selectOption("3");
  await expect(run).toHaveAttribute("data-walk-run", "4|3|0|no|sat");
  await expect(run).toContainText("satisfiable, so WalkSAT missed a model that exists");
  await run.getByLabel("noise").selectOption("0.5");
  await expect(run).toHaveAttribute("data-walk-run", "4|3|0.5|1737|sat");
  const charts = ws.locator("svg.recharts-surface[tabindex='0']");
  await expect(charts).toHaveCount(2);
  await expect(charts.nth(0)).toHaveAccessibleName("Formulas WalkSAT solves by clause-to-variable ratio");
  await expect(charts.nth(1)).toHaveAccessibleName("False clauses during one WalkSAT run");
});

test("the Logic Lab proves entailment by resolution refutation and compares it with model checking", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "Resolution proofs" }).click();
  const res = page.locator("[data-resolution]");
  await res.getByRole("button", { name: "Yes", exact: true }).click();
  await res.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(res.getByText(/^Correct\./)).toBeVisible();
  const view = res.locator("[data-resolution-view]");
  await expect(view).toHaveAttribute("data-resolution-view", "4|8|3|yes");
  await expect(view.locator("[data-resolution-proof] li")).toHaveText(["5. B ∨ C (resolve 1 and 2 on A (round 1))", "9. C (resolve 3 and 5 on B (round 2))", "12. □ (resolve 4 and 9 on C (round 3))"]);
  await res.getByLabel("Example").selectOption("converse");
  await expect(view).toHaveAttribute("data-resolution-view", "3|0|0|no");
  await expect(view.locator("[data-resolution-verdict]")).toContainText("KB does not entail P. Model checking finds a model of KB ∧ ¬P: P = 0, Q = 1.");
  await expect(res.locator("[data-resolution-table]")).toHaveAttribute("data-resolution-table", "4:3/2|4:3/2|8:6/3|8:8/3|4:0/0");
});

test("the Logic Lab proves a query top-down, step by step, and compares it with forward chaining", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "Horn KB: forward and top-down" }).click();
  const td = page.locator("[data-topdown]");
  await td.getByLabel("top-down steps shown").fill("4");
  await expect(td.locator("[data-topdown-result]")).toHaveAttribute("data-topdown-result", "proved");
  await expect(td.locator("[data-topdown-result]")).toHaveAttribute("data-topdown-count", "3|3");
  await expect(td.locator("[data-topdown-trace]")).toContainText("yes ← WetGround · select WetGround · use r1: Rain → WetGround ⟶ yes ← Rain");
  await td.getByLabel("Query").selectOption("Accident");
  await expect(td.locator("[data-topdown-result]")).toHaveCount(0);
  await td.getByLabel("top-down steps shown").fill("7");
  await expect(td.locator("[data-topdown-result]")).toHaveAttribute("data-topdown-result", "failed");
  await expect(td.locator("[data-topdown-result]")).toHaveAttribute("data-topdown-count", "5|6");
  await expect(td.locator("[data-topdown-trace]")).toContainText("no clause has Sprinkler as its head");
  await expect(td.locator("[data-topdown-vs]")).toHaveAttribute("data-topdown-vs", "3|6");

  const cmp = page.locator("[data-chaining]");
  await cmp.getByRole("button", { name: "It never finishes" }).click();
  await cmp.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(cmp.getByText(/^Correct\./)).toBeVisible();
  await expect(cmp.locator("[data-chaining-table]")).toHaveAttribute("data-chaining-table", "3:3/3:3|3:5/6:5|11:4/4:4|4:5/4:x");
  await expect(cmp.locator("[data-chaining-table]")).toContainText("did not finish (stopped at 200)");
});

test("the Multi-Agent Lab compares expectimax with minimax against an adversary and a random opponent", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Game tree: minimax & alpha-beta" }).click();
  const ex = page.locator("[data-expectimax]");
  await expect(ex.locator("[data-expectimax-score]")).toHaveCount(0);
  await ex.getByRole("button", { name: "1: it plays middle and the opponent picks the 1" }).click();
  await ex.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ex.getByText(/^Correct\./)).toBeVisible();
  await expect(ex.locator("[data-expectimax-moves]")).toHaveAttribute("data-expectimax-moves", "3/3.33|1/7|2/2");
  await expect(ex.locator("[data-expectimax-score]")).toHaveAttribute("data-expectimax-score", "3,3.33|1,7");
  await expect(ex.locator("[data-expectimax-note]")).toContainText("Minimax plays left and expectimax plays middle");
  await ex.getByLabel("Tree").selectOption("lab");
  await expect(ex.locator("[data-expectimax-score]")).toHaveAttribute("data-expectimax-score", "3,7.67|3,7.67");
  await expect(ex.locator("[data-expectimax-note]")).toContainText("both rules pick the left move");
  await ex.getByLabel("Tree").selectOption("deep");
  await expect(ex.locator("[data-expectimax-moves]")).toHaveAttribute("data-expectimax-moves", "6/7.50|4/8");
  await expect(ex.locator("[data-expectimax-score]")).toHaveAttribute("data-expectimax-score", "6,7.50|4,8");
});

test("the Multi-Agent Lab runs replicator dynamics on the repeated Prisoner's Dilemma strategies", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Repeated Prisoner's Dilemma" }).click();
  const rp = page.locator("[data-replicator]");
  await rp.getByRole("button", { name: "No, Always Defect keeps the population" }).click();
  await rp.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(rp.getByText(/^Correct\./)).toBeVisible();
  const end = rp.locator("[data-replicator-end]");
  await expect(end).toHaveAttribute("data-replicator-end", /^0\.000\|0\.99\d\|0\.00\d\|0\.000$/);
  await rp.getByLabel("Tit for Tat share").fill("0.1");
  await expect(end).toHaveAttribute("data-replicator-end", "0.000|0.000|1.000|0.000");
  await rp.getByLabel("Starting population").selectOption("equal");
  await expect(end).toHaveAttribute("data-replicator-end", "0.023|0.000|0.977|0.000");
  await expect(rp.locator("[data-replicator-matrix]")).toHaveAttribute("data-replicator-matrix", "3.000,0.000,3.000,1.500|5.000,1.000,1.400,3.000|3.000,0.900,3.000,2.175|4.000,0.500,2.425,2.250");
  await expect(rp.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Strategy shares over generations");
});

test("the Multi-Agent Lab eliminates dominated strategies step by step and runs fictitious play and regret matching", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Dominance & fictitious play" }).click();
  const dl = page.locator("[data-dominance]");
  const el = dl.locator("[data-dominance-elim]");
  await el.getByRole("button", { name: "Up, Left" }).click();
  await el.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(el.getByText(/^Correct\./)).toBeVisible();
  await expect(el.locator("[data-dominance-matrix]")).toHaveAttribute("data-dominance-matrix", "3x3");
  await el.getByLabel("steps shown").fill("4");
  await expect(el.locator("[data-dominance-matrix]")).toHaveAttribute("data-dominance-matrix", "1x1");
  await expect(el.locator("[data-dominance-steps]")).toContainText("Column player: Right beats Centre against every remaining row");

  const fp = dl.locator("[data-dominance-fp]");
  await fp.getByRole("button", { name: "No, they keep cycling" }).click();
  await fp.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(fp.getByText(/^Correct\./)).toBeVisible();
  await expect(fp.locator("[data-dominance-fp-dist]")).toHaveAttribute("data-dominance-fp-dist", "0.000|0.000|0.000");
  await dl.getByLabel("Game").selectOption("cyclic");
  await expect(fp.locator("[data-dominance-fp-dist]")).toHaveAttribute("data-dominance-fp-dist", "0.227|0.179|0.191");
  await expect(fp.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Row player's action frequencies under fictitious play");
  await expect(el.locator("[data-dominance-steps]")).toHaveAttribute("data-dominance-steps", "0");

  const rm = dl.locator("[data-dominance-rm]");
  await rm.getByRole("button", { name: "No, it stays about as far away" }).click();
  await rm.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(rm.getByText(/^Correct\./)).toBeVisible();
  await expect(rm).toContainText("still 0.19 from the equilibrium");
  await expect(rm.locator("[data-rm-dist]")).toHaveAttribute("data-rm-dist", "0.257|0.179|0.223");
  await expect(rm.locator("[data-rm-dist]")).toHaveAttribute("data-rm-regret", "0.0027");
  await expect(rm.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Distance to the nearest equilibrium: regret matching and fictitious play");
  await dl.getByLabel("Game").selectOption("pennies");
  await expect(rm.locator("[data-rm-steps] tbody tr").nth(1)).toContainText("(0.50, 0.50)(0.00, 1.00)(-1.00, -1.00)(0.00, 2.00)");
});

test("the Decision Theory Lab builds a utility function from standard gambles and shows the Allais choices", async ({ page }) => {
  await page.goto("/decision");
  const sg = page.locator("[data-decision-gamble]");
  await sg.getByRole("button", { name: "Bonds", exact: true }).click();
  await sg.getByRole("button", { name: "Commit & reveal" }).first().click();
  await expect(sg.getByText(/^Correct\./).first()).toBeVisible();
  const view = sg.locator("[data-gamble-eu]");
  await expect(view).toHaveAttribute("data-gamble-shape", "neutral");
  await expect(view).toHaveAttribute("data-gamble-best", "Stocks");
  await expect(view).toHaveAttribute("data-gamble-eu", "0.575|0.532|0.450");
  await sg.getByRole("button", { name: "Square-root answers" }).click();
  await expect(view).toHaveAttribute("data-gamble-eu", "0.670|0.729|0.670");
  await expect(view).toHaveAttribute("data-gamble-best", "Bonds");
  await expect(view).toHaveAttribute("data-gamble-shape", "averse");
  await sg.getByLabel("p for a sure 25").fill("0.3");
  await expect(view.locator("[data-gamble-nonmonotone]")).toBeVisible();
  await expect(sg.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Utility from the standard gambles");

  const al = sg.locator("[data-decision-allais]");
  await al.getByRole("button", { name: "No, none at all" }).click();
  await al.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(al.getByText(/^Correct\./)).toBeVisible();
  await expect(al.locator("[data-allais]")).toHaveAttribute("data-allais", "1B|2B");
  await al.getByLabel("u = U($1M)").fill("0.95");
  await expect(al.locator("[data-allais]")).toHaveAttribute("data-allais", "1A|2A");
  await expect(al.locator("[data-allais]")).toContainText("EU(1A) − EU(1B) = 0.0045 and EU(2A) − EU(2B) = 0.0045");
});

test("the Decision Theory Lab prices an imperfect test next to perfect information", async ({ page }) => {
  await page.goto("/decision");
  const ev = page.locator("[data-decision-evsi]");
  await expect(ev.locator("[data-decision-evsi-table]")).toHaveCount(0);
  await ev.getByRole("button", { name: "Between 30% and 70%" }).click();
  await ev.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ev.getByText(/^Correct\./)).toBeVisible();
  await expect(ev.locator("[data-decision-evsi-table]")).toHaveAttribute("data-decision-evsi-table", "positive:0.50|0.80|0|40.00;negative:0.50|0.20|1|0.00");
  await expect(ev.locator("[data-decision-evsi-sum]")).toHaveAttribute("data-decision-evsi-sum", "20.00|10.00|10.00|20.00");
  await expect(ev.locator("[data-decision-evsi-curve]")).toHaveAttribute("data-decision-evsi-curve", "0.600");
  await expect(ev.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Value of the test against its accuracy");

  // a weaker test changes nothing; the medical problem has its own threshold
  await ev.getByLabel("sensitivity").fill("0.55");
  await ev.getByLabel("specificity").fill("0.55");
  await expect(ev.locator("[data-decision-evsi-sum]")).toHaveAttribute("data-decision-evsi-sum", "10.00|10.00|0.00|20.00");
  await expect(ev.locator("[data-decision-evsi-sum]")).toContainText("Both results lead to the same action");
  await ev.getByLabel("Problem").selectOption("medical");
  await expect(ev).toHaveAttribute("data-decision-evsi", "medical");
  await expect(ev.locator("[data-decision-evsi-curve]")).toHaveAttribute("data-decision-evsi-curve", "0.667");
});

test("the Search Lab compares 8-puzzle heuristics: Manhattan distance dominates misplaced tiles", async ({ page }) => {
  await page.goto("/search");
  const pz = page.locator("[data-puzzle8]");
  await expect(pz.locator("[data-puzzle8-table]")).toHaveCount(0);
  await pz.getByRole("button", { name: "About 560, several times fewer" }).click();
  await pz.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(pz.getByText(/^Correct\./)).toBeVisible();
  await expect(pz.locator("[data-puzzle8-table]")).toHaveAttribute("data-puzzle8-table", "4:2.23|1.39|1.38;8:1.91|1.28|1.21;12:1.80|1.33|1.15;16:1.73|1.40|1.27;20:1.67|1.43|1.27");
  const run = pz.locator("[data-puzzle8-run]");
  await expect(run).toHaveAttribute("data-puzzle8-run", "345106728|12:2679,12:124,12:30");
  await expect(run.getByRole("img", { name: "Board: 3 4 5 1 blank 6 7 2 8" })).toBeVisible();
  await pz.getByLabel("Optimal depth").selectOption("20");
  await expect(run).toHaveAttribute("data-puzzle8-run", "630482715|20:60913,20:3757,20:703");
  await pz.getByRole("combobox", { name: /^Puzzle/ }).selectOption({ label: "2" });
  await expect(run).toHaveAttribute("data-puzzle8-run", /^368701254\|20:\d+,20:\d+,20:\d+$/);
});

test("the MDP Lab counts the work of value iteration, in place and not, and of modified policy iteration", async ({ page }) => {
  await page.goto("/mdp");
  const sw = page.locator("[data-mdp-sweeps]");
  await expect(sw).toHaveAttribute("data-mdp-sweeps", "classic");
  await expect(sw.locator("[data-mdp-mpi-table]")).toHaveCount(0);
  await sw.getByRole("button", { name: "An intermediate k (2 to 20)" }).click();
  await sw.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(sw.getByText(/^Correct\./)).toBeVisible();
  await expect(sw.locator("[data-mdp-vi-table]")).toHaveAttribute("data-mdp-vi-table", "21|15|15");
  await expect(sw.locator("[data-mdp-mpi-table]")).toHaveAttribute("data-mdp-mpi-table", "1:21|0|756;2:12|11|531;5:6|20|396;10:4|27|387;20:3|38|450;∞:3|96|972");
  await expect(sw.locator("[data-mdp-inplace-note]")).toContainText("The best order here needs 15 sweeps against 21");
  await expect(sw.locator("[data-mdp-residual]")).toHaveAttribute("data-mdp-residual", "21|15|15");
  await expect(sw.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Largest change per sweep");
  await expect(sw.locator("[data-mdp-pvi-table]")).toHaveAttribute("data-mdp-pvi-table", "189|756;129|2104");
  await expect(sw.locator("[data-mdp-pvi-note]")).toContainText("keeping the priorities current costs more than it saves here");
  await expect(sw.locator("[data-mdp-bound]")).toContainText("within γθ / (1 − γ) = 9.0e-6 of V*");

  // another preset hides the results until a new prediction
  await sw.getByLabel("Preset").selectOption("shortVsLong");
  await expect(sw).toHaveAttribute("data-mdp-sweeps", "shortVsLong");
  await expect(sw.locator("[data-mdp-mpi-table]")).toHaveCount(0);
  await sw.getByRole("button", { name: "k = 1 (value iteration)" }).click();
  await sw.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(sw.getByText(/^Correct\./)).toBeVisible();
  await expect(sw.locator("[data-mdp-vi-table]")).toHaveAttribute("data-mdp-vi-table", "11|9|3");
  await expect(sw.locator("[data-mdp-pvi-note]")).toContainText("still fewer than full sweeps' 1,100");
});

test("the MDP Lab plans with a deadline: the best action depends on the steps left", async ({ page }) => {
  await page.goto("/mdp");
  const fh = page.locator("[data-horizon]");
  await expect(fh.locator("[data-horizon-grid]")).toHaveCount(0);
  await fh.getByRole("button", { name: "West, to the small reward" }).click();
  await fh.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(fh.getByText(/^Correct\./)).toBeVisible();
  const grid = fh.locator("[data-horizon-grid]");
  await expect(grid).toHaveAttribute("data-horizon-grid", ".WWEEEEE./NNNNNNNNN/NNNN.NNNN");
  await expect(fh).toContainText("4 states (outlined) act differently");
  await fh.getByLabel("steps left k").fill("6");
  await expect(grid).toHaveAttribute("data-horizon-grid", ".WEEEEEE./NNNNNNNNN/NNNNNNNNN");
  const chart = fh.locator("[data-horizon-differ]");
  await expect(chart).toHaveAttribute("data-horizon-differ", /^23,18,13,8,4,2,1,1,0,0,/);
  await expect(chart).toHaveAttribute("data-horizon-settled", "9");
  await expect(fh).toContainText("From 9 steps left on, every state acts as it would with no deadline");
  await expect(fh.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("States acting differently from the infinite-horizon policy");
  await fh.getByLabel("Preset").selectOption("classic");
  await expect(chart).toHaveAttribute("data-horizon-differ", /^8,6,4,1,0,/);
  await expect(chart).toHaveAttribute("data-horizon-settled", "5");
  await expect(grid).toHaveAttribute("data-horizon-grid", "EEE./N.N./NENW");
});

test("Dyna-Q plans with a learned model, and misses a shortcut that opens later", async ({ page }) => {
  await page.goto("/reinforcement");
  // the reading guide lists the six tabs and opens one
  const guide = page.locator("[data-rl-guide]");
  await expect(guide).toHaveAttribute("data-rl-guide", "6");
  await guide.getByText("Reading guide: the six tabs in order").click();
  await expect(guide.getByRole("listitem")).toHaveCount(6);
  await guide.getByRole("button", { name: "Planning with a model", exact: true }).click();
  const dy = page.locator("[data-dyna]");
  await expect(dy.locator("[data-dyna-table]")).toHaveCount(0);
  await dy.getByRole("button", { name: "5", exact: true }).click();
  await dy.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(dy.getByText(/^Correct\./)).toBeVisible();
  await expect(dy.locator("[data-dyna-table]")).toHaveAttribute("data-dyna-table", "0:-58.5|-27.3|9;5:-39.2|-21.2|9;20:-40.8|-24.4|9;50:-43.2|-28.1|9");
  const sc = dy.locator("[data-dyna-shortcut]");
  await expect(sc).toHaveAttribute("data-dyna-shortcut", /^0:\d+\|[\d.]+;10:16\|[\d.]+;50:16\|[\d.]+;10\+:10\|12\.5;50\+:10\|12\.5$/);
  await expect(sc.getByRole("img", { name: /^Dyna-Q with 50 planning steps, after 300 more episodes: its greedy path is 16 steps$/ })).toBeVisible();
  await expect(sc.getByRole("img", { name: "Dyna-Q+ with 50 planning steps: its greedy path is 10 steps" })).toBeVisible();
  await expect(sc.locator("[data-dyna-plus]")).toContainText("it takes 12.5 and 12.5 steps per episode");
  await expect(sc.locator("[data-dyna-kappa]")).toHaveAttribute("data-dyna-kappa", /^0\.0003:16\|17\.6\|17\.6;0\.001:10\|18\.2\|12\.5;0\.003:(loop|\d+)\|61\.3\|31\.4$/);

  // when the known route closes, Dyna-Q adapts
  const bl = dy.locator("[data-dyna-blocking]");
  await expect(bl).toHaveAttribute("data-dyna-blocking", "0:18|5000.0|20.5;10:16|2047.5|18.2;50:16|623.5|17.4");
  await expect(bl.getByRole("img", { name: "Dyna-Q with 50 planning steps, after 300 more episodes: its greedy path is 16 steps" })).toBeVisible();

  // prioritised sweeping, behind its own prediction
  const sw = dy.locator("[data-dyna-sweep]");
  await sw.getByRole("button", { name: "Prioritised sweeping", exact: true }).click();
  await sw.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(sw.getByText(/^Correct\./)).toBeVisible();
  await expect(sw.locator("[data-dyna-sweep-table]")).toHaveAttribute("data-dyna-sweep-table", "5:7|5042.5|7|2382.5;20:7|21750|7|7690");

  // a counted model in the slippery world, behind its own prediction
  const sl = dy.locator("[data-dyna-slippery]");
  await expect(sl.locator("[data-dyna-slippery-table]")).toHaveCount(0);
  await sl.getByRole("button", { name: "Dyna-Q, counted model", exact: true }).click();
  await sl.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(sl.getByText(/^Correct\./)).toBeVisible();
  await expect(sl.locator("[data-dyna-slippery-table]")).toHaveAttribute("data-dyna-slippery-table", "1:0.371|0.593|0.412;2:0.345|0.589|0.412;3:0.367|0.597|0.204;4:0.442|0.630|0.410;5:0.420|0.550|0.410");
  await expect(sl.locator("[data-dyna-slippery-off]")).toHaveCount(1);
  await expect(sl.locator("[data-dyna-slippery-off='3']")).toContainText("east from row 1, column 3");

  // optimistic starting values, then the error over episodes
  const op = dy.locator("[data-dyna-optimistic]");
  await expect(op.locator("[data-dyna-optimistic-table]")).toHaveCount(0);
  await op.getByRole("button", { name: "All 5", exact: true }).click();
  await op.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(op.getByText(/^Correct\./)).toBeVisible();
  await expect(op.locator("[data-dyna-optimistic-table]")).toHaveAttribute("data-dyna-optimistic-table", "1:0.412|0.428|0.427;2:0.412|0.421|0.420;3:0.204|0.215|0.421;4:0.410|0.406|0.416;5:0.410|0.421|0.402");
  await expect(op.locator("[data-dyna-optimistic-half='3']")).toContainText("only 7 times (522 with q₀ = 1)");
  await expect(op.locator("[data-dyna-optimistic-path]")).toContainText("lands at 0.432 with q₀ = 0");
  await expect(op.locator("[data-dyna-curve]")).toHaveAttribute("data-dyna-curve", "0.040|0.172|0.050|0.006");
  await expect(op.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Error in the start state's value");

  // a count-based bonus against optimism, run one seed at a time, with a choice of seeds
  const ex = dy.locator("[data-dyna-explore]");
  await ex.getByRole("button", { name: "counted, q₀ = 1", exact: true }).click({ timeout: 20000 });
  await ex.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(ex.getByText(/^Correct\./)).toBeVisible();
  await expect(ex.locator("[data-dyna-explore-table]")).toHaveAttribute("data-dyna-explore-table", "counted:4|2;optimistic:5|5;bonus05:5|4;bonus10:1|3");
  await ex.getByLabel("Seeds").selectOption("10");
  await expect(ex.locator("[data-dyna-explore-table]")).toHaveAttribute("data-dyna-explore-table", "counted:7|7;optimistic:9|10;bonus05:7|6;bonus10:3|7", { timeout: 20000 });
  await expect(ex.locator("[data-dyna-explore-note]")).toContainText("above the true 0.420 on 7 (β = 0.05) and 10 (β = 0.1) of them");
});

test("the Decision Theory Lab solves a test-then-treat decision network by checking every policy and by backward induction", async ({ page }) => {
  await page.goto("/decision");
  const dn = page.locator("[data-decision-network]");
  await expect(dn.locator("[data-dn-policies]")).toHaveCount(0);
  await dn.getByRole("button", { name: "Test, and treat only if positive" }).click();
  await dn.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(dn.getByText(/^Correct\./)).toBeVisible();
  const view = dn.locator("[data-dn-policies]");
  await expect(view).toHaveAttribute("data-dn-policies", "test, treat if positive:92.50;no test, don't treat:90.00;no test, treat:88.00;test, never treat:88.00;test, always treat:86.00;test, treat if negative:81.50");
  await expect(view).toContainText("There are 16 policies");
  await expect(dn.locator("[data-dn-backward]")).toHaveAttribute("data-dn-backward", "none:0.10|N;pos:0.33|T;neg:0.01|N|test");
  await expect(dn.locator("[data-dn-worth]")).toHaveAttribute("data-dn-worth", "4.50");
  await expect(dn.locator("[data-dn-cross]")).toContainText("The lines cross at a cost of 4.50");
  await dn.getByRole("slider", { name: "test cost", exact: true }).fill("5");
  await expect(view).toHaveAttribute("data-dn-policies", /^no test, don't treat:90\.00;test, treat if positive:89\.50;/);
  await expect(dn.locator("[data-dn-backward]")).toHaveAttribute("data-dn-backward", /\|no$/);
  await expect(dn.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Best expected utility against the test's cost");
});

test("the Multi-Agent Lab compares first-price and second-price auctions: bidding your value is dominant only under Vickrey", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Auctions", exact: true }).click();
  const au = page.locator("[data-auctions]");
  await expect(au.locator("[data-auction-bid]")).toHaveCount(0);
  await au.getByRole("button", { name: "Exactly 70, your value" }).click();
  await au.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(au.getByText(/^Correct\./)).toBeVisible();
  const bid = au.locator("[data-auction-bid]");
  await expect(bid).toHaveAttribute("data-auction-bid", /^second\|3\|1\|70\|6\.00\|\d+\.\d\d$/);
  await expect(au.locator("[data-auction-best]")).toHaveAttribute("data-auction-best", "1:35.00|70.00;3:52.50|70.00;9:63.00|70.00");
  await au.getByLabel("rule").selectOption("first");
  await expect(bid).toHaveAttribute("data-auction-bid", /^first\|3\|1\|70\|0\.00\|0\.00$/);
  await expect(bid).toContainText("The best bid here is 52.50");
  await au.getByRole("slider", { name: "your bid", exact: true }).fill("53");
  await expect(bid).toHaveAttribute("data-auction-bid", /^first\|3\|1\|53\|2\.53\|/);
  await au.getByRole("combobox", { name: /^rivals(?! bid)/ }).selectOption("9");
  await expect(bid).toContainText("The best bid here is 63.00");
  await au.getByLabel("rivals bid").selectOption("0.75");
  await expect(au.locator("[data-auction-best]")).toHaveAttribute("data-auction-best", "1:35.00|70.00;3:52.50|70.00;9:63.00|70.00");
  await expect(au.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Expected profit against the bid");
});

test("the Constraint Satisfaction Lab compares backjumping with backtracking: one jump from F to A instead of a long thrash", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-backjump-lab]");
  const ex = lab.locator("[data-backjump]");
  await expect(ex).toHaveAttribute("data-backjump", "thrash|123|17|46|1|F>A");
  await expect(ex).toContainText("so the search went back to A, the latest variable in that set");
  await expect(lab.locator("[data-backjump-table]")).toHaveCount(0);
  await lab.getByRole("combobox", { name: /^problem/ }).selectOption("queens");
  await expect(ex).toHaveAttribute("data-backjump", /^queens8\|876\|765\|105\|81\|/);
  await lab.getByRole("combobox", { name: /^problem/ }).selectOption("random");
  await lab.getByRole("slider", { name: "seed", exact: true }).fill("4");
  await expect(ex).toHaveAttribute("data-backjump", /^random4\|12403\|119\|2058\|6\|/);
  await expect(ex).toContainText("Both methods return the same solution: yes");
  await lab.getByRole("button", { name: "Backjumping tries over 100 times fewer" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-backjump-table]")).toHaveAttribute("data-backjump-table", "4:26/26;6:171/161;8:876/765;10:975/881;12:3066/2586;14:26495/22860|1100621/7894");
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Assignments tried per seed");
});

test("the Multi-Agent Lab runs Monte Carlo tree search on tic-tac-toe and checks its moves against minimax", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Game tree: minimax & alpha-beta", exact: true }).click();
  const lab = page.locator("[data-mcts-lab]");
  const ex = lab.locator("[data-mcts]");
  await expect(ex).toHaveAttribute("data-mcts", "hiddenWin|100|1|4|not|101");
  await expect(lab.locator("[data-mcts-chart]")).toHaveCount(0);
  await lab.getByRole("combobox", { name: /^playouts/ }).selectOption("3000");
  await expect(ex).toHaveAttribute("data-mcts", /^hiddenWin\|3000\|1\|6\|optimal\|/);
  await expect(ex).toContainText("UCT plays cell 6, the most visited, which is a minimax-optimal move");
  await lab.getByRole("combobox", { name: /^position/ }).selectOption("centreDraw");
  await lab.getByRole("combobox", { name: /^playouts/ }).selectOption("100");
  await expect(ex).toHaveAttribute("data-mcts", /^centreDraw\|100\|1\|8\|not\|/);
  await lab.getByRole("button", { name: "Rarely (under 25%)" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mcts-chart]")).toHaveAttribute("data-mcts-chart", "0,3,7,6,25,30|8,5,13,27,30,30|11,18,16,27,30,30");
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Optimal moves against playouts");
});

test("the MDP Lab tracks a belief in the tiger problem and shows the optimal values over beliefs", async ({ page }) => {
  await page.goto("/mdp");
  const lab = page.locator("[data-tiger-lab]");
  const tr = lab.locator("[data-tiger]");
  await expect(tr).toHaveAttribute("data-tiger", "-|0.5000|1|listen");
  await lab.getByRole("button", { name: "listen: hear left" }).click();
  await expect(tr).toHaveAttribute("data-tiger", "L|0.8500|1|listen");
  await expect(tr).toContainText("b' = 0.85·0.500 / (0.85·0.500 + 0.15·0.500) = 0.850");
  await lab.getByRole("button", { name: "listen: hear left" }).click();
  await expect(tr).toHaveAttribute("data-tiger", "LL|0.9698|1|openRight");
  await lab.getByRole("combobox", { name: /^steps left/ }).selectOption("3");
  await expect(tr).toHaveAttribute("data-tiger", "LL|0.9698|3|listen");
  await lab.getByRole("button", { name: "listen: hear right" }).click();
  await expect(tr).toHaveAttribute("data-tiger", "LLR|0.8500|3|listen");
  await expect(lab.locator("[data-tiger-values]")).toHaveCount(0);
  await lab.getByRole("button", { name: "Listen again" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-tiger-values]")).toHaveAttribute("data-tiger-values", "3:-1.00|5:-2.00|7:2.72");
  await expect(lab.locator("[data-tiger-policy]")).toHaveAttribute("data-tiger-policy", "0.100,0.900,1.000|0.019,0.981,1.000|0.003,0.997,1.000");
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Optimal value against the belief");
});

test("the Reinforcement Learning Lab learns a softmax policy on the bandit: the baseline matters once rewards are shifted", async ({ page }) => {
  await page.goto("/reinforcement");
  const lab = page.locator("[data-gradient-lab]");
  const run = lab.locator("[data-gradient]");
  await expect(run).toHaveAttribute("data-gradient", /^0\|b\|0\.1\|1\|0\.\d{3}\|\d+$/);
  await lab.getByRole("combobox", { name: /^shift every mean by/ }).selectOption("4");
  await expect(run).toHaveAttribute("data-gradient", /^4\|b\|/);
  await lab.getByLabel("baseline (average reward so far)").uncheck();
  await expect(run).toHaveAttribute("data-gradient", /^4\|nob\|0\.1\|1\|/);
  await expect(lab.locator("[data-gradient-chart]")).toHaveCount(0);
  await lab.getByRole("button", { name: "The gradient method without a baseline" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const chart = lab.locator("[data-gradient-chart]");
  await expect(chart).toHaveAttribute("data-gradient-chart", "4|0.984,0.473,0.927,0.928");
  await lab.getByRole("combobox", { name: /^chart: shift/ }).selectOption("0");
  await expect(chart).toHaveAttribute("data-gradient-chart", "0|0.983,0.983,0.922,0.923");
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Best-arm pulls over time");
});

test("the Search Lab runs LRTA*: the cup misleads the first trial, and the raised h values fix it by trial 4", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-lrta-lab]");
  const ex = lab.locator("[data-lrta]");
  await expect(ex).toHaveAttribute("data-lrta", "open|1|7|7|1");
  await lab.getByRole("combobox", { name: /^grid/ }).selectOption("cup");
  await expect(ex).toHaveAttribute("data-lrta", "cup|1|37|11|4");
  await lab.getByRole("slider", { name: "trial", exact: true }).fill("4");
  await expect(ex).toHaveAttribute("data-lrta", "cup|4|11|11|4");
  await expect(ex).toContainText("From trial 4 on, every trial takes a shortest path.");
  await expect(lab.locator("[data-lrta-chart]")).toHaveCount(0);
  await lab.getByRole("button", { name: "No, it wanders first, but later trials find a shortest path" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-lrta-chart]")).toHaveAttribute("data-lrta-chart", /^open:7(,7){11}\|cup:37,25,23,11(,11){8}\|spiral:91,17,25,29,17,15(,15){6}$/);
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Path length per trial");
});

test("the Bayesian Universe smooths the machine HMM and finds the Viterbi path", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-smoothing-lab]");
  await expect(lab.locator("[data-smooth]")).toHaveCount(0);
  await lab.getByRole("button", { name: "Lower", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-smooth]");
  await expect(ex).toHaveAttribute("data-smooth", "0110010000|0000000000|0110000000");
  await expect(lab.locator("[data-smooth-chart]")).toHaveAttribute("data-smooth-chart", /^0\.308,0\.719,0\.740,0\.454,0\.388,0\.469,/);
  await expect(ex).toContainText("a machine that worked all day and had unlucky failed checks");
  await lab.getByRole("button", { name: "hour 4: pass" }).click();
  await expect(ex).toHaveAttribute("data-smooth", "0111010000|0111110000|0111110000");
  await expect(lab.locator("svg.recharts-surface[tabindex='0']")).toHaveAccessibleName("Filtered and smoothed P(Faulty)");
});

test("the Planning Lab plans for a sensorless vacuum robot over belief states", async ({ page }) => {
  await page.goto("/planning");
  const lab = page.locator("[data-sensorless-lab]");
  const run = lab.locator("[data-sensorless]");
  await expect(run).toHaveAttribute("data-sensorless", "2|none|4|8,4,2,2,1|0");
  // the planning page is large and may still be hydrating; a value typed before hydration sticks in the
  // input without reaching React, so move the slider away and back until the change takes
  await expect(async () => {
    await lab.getByRole("slider", { name: "squares", exact: true }).fill("2");
    await lab.getByRole("slider", { name: "squares", exact: true }).fill("3");
    await expect(run).toHaveAttribute("data-sensorless", "3|none|7|24,16,8,4,4,2,2,1|0", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("slider", { name: "after step", exact: true }).fill("2");
  await expect(run).toHaveAttribute("data-sensorless", "3|none|7|24,16,8,4,4,2,2,1|2");
  await expect(run).toContainText("After 2 of 7 actions the robot could be in any of 8 states");
  await lab.getByRole("combobox", { name: /^start knowledge/ }).selectOption("pos");
  await expect(run).toHaveAttribute("data-sensorless", "3|pos|5|8,4,4,2,2,1|0");
  await expect(lab.locator("[data-sensorless-table]")).toHaveCount(0);
  await lab.getByRole("button", { name: "7", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sensorless-table]")).toHaveAttribute("data-sensorless-table", /^2n:4\/3\/11;2p:3\/3\/7;2d:4\/3\/13;3n:7\/6\/62;/);
});

test("the Logic Lab unifies atoms and chains forward with variables", async ({ page }) => {
  await page.goto("/logic");
  const tab = page.getByRole("button", { name: "Variables: unification and chaining" });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-fol-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-fol-lab]");
  const uni = lab.locator("[data-unify]");
  await expect(uni).toHaveAttribute("data-unify", "Y/john, X/mother(john)|4|4");
  await uni.getByRole("combobox", { name: /^example/ }).selectOption("occurs");
  await expect(uni).toHaveAttribute("data-unify", "fail:occurs|4|4");
  await expect(uni).toContainText("occurs check");
  await uni.getByRole("textbox", { name: "second atom" }).fill("p(Y, g(Y))");
  await expect(uni).toHaveAttribute("data-unify", "fail:clash|3|3");
  await uni.getByRole("textbox", { name: "second atom" }).fill("p(a, Y)");
  await expect(uni).toHaveAttribute("data-unify", "X/a, Y/f(a)|4|4");
  await expect(lab.locator("[data-fol-chain]")).toHaveCount(0);
  await lab.getByRole("button", { name: "Round 4", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const chain = lab.locator("[data-fol-chain]");
  await expect(chain).toHaveAttribute("data-fol-chain", "linear|naive|9/9,4/13,2/15,1/16,0/16|4|5");
  await chain.getByRole("combobox", { name: /^evaluation/ }).selectOption("semi-naive");
  await expect(chain).toHaveAttribute("data-fol-chain", "linear|semi-naive|9/9,4/4,2/2,1/1,0/0|4|5");
  await chain.getByRole("combobox", { name: /^knowledge base/ }).selectOption("doubling");
  await expect(chain).toHaveAttribute("data-fol-chain", "doubling|semi-naive|9/9,4/4,3/5,0/2|3|4");
  await chain.getByRole("slider", { name: "after round", exact: true }).fill("3");
  await expect(chain).toContainText("ancestor(ann, eve) ← ancestor(ann, cal) ∧ ancestor(cal, eve)");
  await chain.getByRole("textbox", { name: "knowledge base" }).fill("parent(a, b).\nparent(b, c).\nancestor(X, Y) :- parent(X, Y).\nancestor(X, Z) :- parent(X, Y), ancestor(Y, Z).");
  await chain.getByRole("textbox", { name: "query" }).fill("ancestor(a, c)");
  await expect(chain).toHaveAttribute("data-fol-chain", "custom|semi-naive|2/2,1/1,0/0|2|3");
  await expect(lab.locator("[data-fol-table]")).toHaveAttribute("data-fol-table", /;32:32\/10912\/496\/7\/11067\/4991$/);
});

test("the RL Lab compares TD(0) and Monte Carlo prediction on a random walk", async ({ page }) => {
  await page.goto("/reinforcement");
  const tab = page.getByRole("button", { name: "TD vs Monte Carlo prediction", exact: true });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-td-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-td-lab]");
  const ex = lab.locator("[data-td]");
  await expect(ex).toHaveAttribute("data-td", "1|0.1|1|0.500,0.500,0.500,0.500,0.550|0.500,0.500,0.595,0.595,0.550");
  await expect(ex).toContainText("V(E) ← 0.500 + 0.1·[1 + 0 − 0.500] = 0.550");
  await lab.getByRole("slider", { name: "episode", exact: true }).fill("2");
  await expect(ex).toHaveAttribute("data-td", /^1\|0\.1\|2\|/);
  await expect(lab.locator("[data-td-table]")).toHaveCount(0);
  await lab.getByRole("button", { name: "TD(0)", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-td-table]")).toHaveAttribute("data-td-table", "td0.05:0.175/0.035/90;td0.1:0.128/0.054/45;td0.15:0.094/0.069/25;mc0.01:0.212/0.094/100;mc0.02:0.196/0.079/87;mc0.04:0.177/0.103/87");
  await expect(lab.locator("[data-td-chart]")).toHaveAttribute("data-td-chart", "0.035,0.069,0.079,0.103");
});

test("the Bayesian Universe builds a noisy-OR table and shows explaining away", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-noisyor-lab]");
  await expect(lab.locator("[data-noisyor]")).toHaveCount(0);
  await expect(async () => {
    await lab.getByRole("button", { name: "0.81", exact: true }).click();
    await expect(lab.getByRole("button", { name: "Commit & reveal" })).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-noisyor]");
  await expect(ex).toHaveAttribute("data-noisyor", "0.6,0.5,0.3|0.05|110|0.810|0.290|0.143");
  await ex.getByRole("checkbox", { name: "allergy present" }).check();
  await expect(ex).toHaveAttribute("data-noisyor", "0.6,0.5,0.3|0.05|111|0.867|0.290|0.143");
  await ex.getByRole("slider", { name: "leak λ", exact: true }).fill("0");
  await expect(ex).toHaveAttribute("data-noisyor", /^0\.6,0\.5,0\.3\|0\|111\|0\.860\|/);
  await expect(ex).toContainText("= 1 − (1 − 0) × (1 − 0.6) × (1 − 0.5) × (1 − 0.3) = 0.860");
  await expect(lab.locator("[data-noisyor-table]")).toHaveAttribute("data-noisyor-table", "independent:0.772/0.772;synergy:0.900/0.147;saturation:0.800/0.958");
});

test("the Multi-Agent Lab compares voting rules on ranked ballots", async ({ page }) => {
  await page.goto("/multi-agent");
  const tab = page.getByRole("button", { name: "Voting", exact: true });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-voting-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-voting-lab]");
  const ex = lab.locator("[data-vote]");
  await expect(ex).toHaveAttribute("data-vote", "disagree|A|B|C|D|-");
  await ex.getByRole("combobox", { name: /^example/ }).selectOption("cycle");
  await expect(ex).toHaveAttribute("data-vote", "cycle|A|A|A|-|A>B>C");
  await expect(ex).toContainText("none: A beats B beats C beats A");
  await ex.getByRole("textbox", { name: "ballots" }).fill("4: A > B > C\n3: B > C > A\n2: C > B > A");
  await expect(ex).toHaveAttribute("data-vote", "custom|A|B|B|B|-");
  await expect(ex).toContainText("Condorcet loser: A");
  await expect(lab.locator("[data-vote-table]")).toHaveCount(0);
  await lab.getByRole("button", { name: "About 90%", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-vote-table]")).toHaveAttribute("data-vote-table", "3:903/735/818/875/704/18;4:853/588/747/791/578/37;5:781/500/670/684/502/80");
});

test("the CSP Lab finds the cheapest schedule by branch and bound", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-softcsp-lab]");
  await expect(lab.locator("[data-bnb]")).toHaveCount(0);
  await expect(async () => {
    await lab.getByRole("button", { name: "About 180", exact: true }).click();
    await expect(lab.getByRole("button", { name: "Commit & reveal" })).toBeEnabled({ timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-bnb]");
  await expect(ex).toHaveAttribute("data-bnb", "bound|6|184|190|190");
  await ex.getByRole("combobox", { name: /^search/ }).selectOption("all");
  await expect(ex).toHaveAttribute("data-bnb", "all|6|1316|1799|1799");
  await ex.getByRole("combobox", { name: /^search/ }).selectOption("bnb");
  await expect(ex).toHaveAttribute("data-bnb", "bnb|6|380|386|386");
  await ex.getByRole("slider", { name: "event", exact: true }).fill("1");
  await expect(ex).toContainText("Algebra = Mon AM");
  await expect(lab.locator("[data-bnb-table]")).toHaveAttribute("data-bnb-table", "6:3209/476/241;8:24446/2558/1124;10:135418/9496/5063;12:1031056/90227/41550");
});

test("the Decision Lab weighs several attributes with an additive utility", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-maut-lab]");
  const ex = lab.locator("[data-maut]");
  await expect(ex).toHaveAttribute("data-maut", "5,5,5,5|theory|6.50,5.50,6.00,6.00,4.25");
  await expect(async () => {
    await lab.getByRole("slider", { name: "feasibility", exact: true }).fill("9");
    await lab.getByRole("slider", { name: "feasibility", exact: true }).fill("10");
    await expect(ex).toHaveAttribute("data-maut", /^5,10,5,5\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toHaveAttribute("data-maut", "5,10,5,5|replication|5.60,6.20,6.40,6.00,4.80");
  await expect(ex).toContainText("U(replication) = 0.20·5 + 0.40·8 + 0.20·5 + 0.20·6 = 6.40");
  await expect(lab.locator("[data-maut-table]")).toHaveCount(0);
  await lab.getByRole("button", { name: "Never", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-maut-table]")).toHaveAttribute("data-maut-table", "theory:0.668;benchmark:0.122;replication:0.21;tool:0;survey:0");
});

test("the Logic Lab diagnoses a circuit from conflicts between assumables and observations", async ({ page }) => {
  await page.goto("/logic");
  const tab = page.getByRole("button", { name: "Diagnosis with assumables" });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-diagnosis-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-diagnosis-lab]");
  await expect(lab.locator("[data-diagnosis]")).toHaveCount(0);
  await lab.getByRole("button", { name: "3", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-diagnosis]");
  await expect(ex).toHaveAttribute("data-diagnosis", "up-up-dark-dark|cb1+s1+l1;cb1+s2+l2|cb1;s1+s2;s1+l2;s2+l1;l1+l2");
  await ex.getByRole("combobox", { name: /^light l2/ }).selectOption("lit");
  await expect(ex).toHaveAttribute("data-diagnosis", "up-up-dark-lit|cb1+s1+l1|cb1;s1;l1");
  await ex.getByRole("combobox", { name: /^light l1/ }).selectOption("lit");
  await expect(ex).toHaveAttribute("data-diagnosis", "up-up-lit-lit|-|∅");
  await expect(ex).toContainText("the only diagnosis is the empty set");
  await expect(lab.locator("[data-diagnosis-table]")).toHaveAttribute("data-diagnosis-table", "bothDark:2/5/1;oneDark:1/3/3;switchDown:1/3/3;allWell:0/1/0;unseen:1/3/3");
});

test("the Multi-Agent Lab checks a traffic light's incentive constraints and finds the best correlated equilibrium", async ({ page }) => {
  await page.goto("/multi-agent");
  const tab = page.getByRole("button", { name: "Correlated equilibria" });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-ce-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-ce-lab]");
  await expect(lab.locator("[data-ce]")).toHaveCount(0);
  await lab.getByRole("button", { name: "Only Chicken" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-ce]");
  await expect(ex).toHaveAttribute("data-ce", "chicken|0.000,0.333,0.333,0.333|ce|10.00");
  await expect(ex).toContainText("obeying earns 4.00, switching to Dare 3.50 ✓");
  await ex.getByRole("spinbutton", { name: "weight Swerve / Swerve" }).fill("4");
  await expect(ex).toHaveAttribute("data-ce", "chicken|0.000,0.167,0.167,0.667|not|11.00");
  await expect(ex).toContainText("Not a correlated equilibrium");
  await ex.getByRole("button", { name: "best total" }).click();
  await expect(ex).toHaveAttribute("data-ce", "chicken|0.000,0.250,0.250,0.500|ce|10.50");
  await ex.getByRole("combobox", { name: /^game/ }).selectOption("intersection");
  await ex.getByRole("button", { name: "best total" }).click();
  await expect(ex).toHaveAttribute("data-ce", /^intersection\|.*\|ce\|1\.00$/);
  await expect(lab.locator("[data-ce-table]")).toHaveAttribute("data-ce-table", "chicken:9/9.33/10.5/5;intersection:1/1/1/5;battle:3/3/3/5;prisoners:2/2/2/1;stag:8/8/8/5;pennies:-/0/0/1");
});

test("the Constraints Lab breeds n-queens boards with a genetic algorithm and compares it at equal evaluations", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-ga-lab]");
  await lab.scrollIntoViewIfNeeded();
  await expect(lab.locator("[data-ga]")).toHaveCount(0);
  await expect(async () => {
    await lab.getByRole("button", { name: "Crossover helps the GA, but restart hill climbing beats both" }).click();
    await lab.getByRole("button", { name: "Commit & reveal" }).click();
    await expect(lab.getByText(/^Correct\./)).toBeVisible({ timeout: 1000 });
  }).toPass();
  const ex = lab.locator("[data-ga]");
  await expect(ex).toHaveAttribute("data-ga", "1|x|0.3|799|44");
  await expect(ex).toContainText("solved in generation 44, after 799 fitness evaluations: 53174602");
  await ex.getByRole("combobox", { name: /^children/ }).selectOption("m");
  await expect(ex).toHaveAttribute("data-ga", "1|m|0.3|-|165");
  await ex.getByRole("slider", { name: "generation", exact: true }).fill("0");
  await expect(ex).toContainText("copied");
  await ex.getByRole("combobox", { name: /^children/ }).selectOption("x");
  await ex.getByRole("slider", { name: "generation", exact: true }).fill("0");
  await expect(ex).toContainText("breeding generation 1 (first 4 of 9 pairs):");
  await expect(ex).toContainText("#7 (20) × #0 (18) cut 7 → 77736044 (23), 12307007 (19)");
  await expect(lab.locator("[data-ga-table]")).toHaveAttribute("data-ga-table", "ga:16/35/54/60;mut:9/22/30/42;hc:35/89/100/100");
});

test("the Logic Lab derives conclusions under negation as failure and shows a new fact withdrawing them", async ({ page }) => {
  await page.goto("/logic");
  const tab = page.getByRole("button", { name: "Horn KB: forward and top-down" });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-naf-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-naf-lab]");
  await expect(lab.locator("[data-naf]")).toHaveCount(0);
  await lab.getByRole("button", { name: "live_w1, live_w2 and lit_l1 are lost, and dark_l1 is gained" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-naf]");
  await expect(ex).toHaveAttribute("data-naf", "lights|lit_l1, live_outside, live_w1, live_w2, up_s1|-|–|–");
  await expect(ex).toContainText("stratum 2: dark_l1");
  await ex.getByRole("combobox", { name: /^add a fact/ }).selectOption("tripped_cb1");
  await expect(ex).toHaveAttribute("data-naf", "lights|lit_l1, live_outside, live_w1, live_w2, up_s1|tripped_cb1|lit_l1, live_w1, live_w2|dark_l1");
  await ex.getByRole("combobox", { name: /^example/ }).selectOption("birds");
  await expect(ex).toHaveAttribute("data-naf", "birds|bird, flies, sparrow|-|–|–");
  await ex.getByRole("textbox", { name: "knowledge base" }).fill("p <- not q.\nq <- not p.");
  await expect(ex).toHaveAttribute("data-naf", "custom|not-stratified|p,q");
  await expect(lab.locator("[data-naf-table]")).toHaveAttribute("data-naf-table", "birds+abnormal:flies/-;birds+penguin:flies/abnormal;lights+broken_l1:lit_l1/dark_l1;lights+broken_s1:lit_l1,live_w2/dark_l1;lights+tripped_cb1:lit_l1,live_w1,live_w2/dark_l1");
});

test("the Reinforcement Learning Lab compares potential-based shaping with a naive bonus that changes the task", async ({ page }) => {
  await page.goto("/reinforcement");
  const tab = page.getByRole("button", { name: "Gridworld Q-learning" });
  await expect(async () => {
    await tab.last().click();
    await expect(page.locator("[data-shape-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-shape-lab]");
  await expect(lab.locator("[data-shape]")).toHaveCount(0);
  await lab.getByRole("button", { name: "Yes: the greedy policy circles and never reaches the goal" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-shape]");
  await expect(ex).toHaveAttribute("data-shape", /^manhattan\|1\|200\|\d+\|12\|58$/);
  await ex.getByRole("combobox", { name: /^shaping/ }).selectOption("true");
  await expect(ex).toHaveAttribute("data-shape", /^true\|1\|200\|\d+\|12\|10$/);
  await ex.getByRole("combobox", { name: /^shaping/ }).selectOption("naive");
  await expect(ex).toHaveAttribute("data-shape", /^naive\|1\|200\|\d+\|-\|-$/);
  await expect(ex).toContainText("greedy path from S never reaches the goal");
  await expect(lab.locator("[data-shape-table]")).toHaveAttribute("data-shape-table", "none:191.6/39/23;manhattan:64.6/50/57;true:18.4/50/6;naive:397.3/0/-");
});

test("the Bayesian Universe separates seeing from doing in a confounded clinic", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-cause-lab]");
  await lab.scrollIntoViewIfNeeded();
  await expect(lab.locator("[data-cause]")).toHaveCount(0);
  await expect(async () => {
    await lab.getByRole("button", { name: "The within-group comparison: treatment raises recovery by 10 points" }).click();
    await lab.getByRole("button", { name: "Commit & reveal" }).click();
    await expect(lab.getByText(/^Correct\./)).toBeVisible({ timeout: 1000 });
  }).toPass();
  const ex = lab.locator("[data-cause]");
  await expect(ex).toHaveAttribute("data-cause", "0.50|0.20|0.80|-0.200|0.100");
  await expect(ex).toContainText("Simpson's paradox: the treatment helps in both groups");
  await expect(ex).toContainText("P(R | do(T=1)) = 0.90×0.50 + 0.40×0.50 = 0.650");
  await ex.getByRole("button", { name: "no confounding" }).click();
  await expect(ex).toHaveAttribute("data-cause", "0.50|0.50|0.50|0.100|0.100");
  await expect(ex).toContainText("Seeing and doing agree");
  await ex.getByRole("slider", { name: "P(treated | severe)", exact: true }).fill("0.7");
  await expect(ex).toHaveAttribute("data-cause", "0.50|0.50|0.70|-0.004|0.100");
  await expect(lab.locator("[data-cause-table]")).toHaveAttribute("data-cause-table", "0:0.100/0.100;0.2:0.000/0.100;0.4:-0.100/0.100;0.6:-0.200/0.100;0.8:-0.300/0.100");
});

test("the Decision Lab finds which inputs a decision is sensitive to and where it switches", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-sens-lab]");
  await lab.scrollIntoViewIfNeeded();
  await expect(lab.locator("[data-sens]")).toHaveCount(0);
  await expect(async () => {
    await lab.getByRole("button", { name: "The probability of a recession" }).click();
    await lab.getByRole("button", { name: "Commit & reveal" }).click();
    await expect(lab.getByText(/^Correct\./)).toBeVisible({ timeout: 1000 });
  }).toPass();
  const ex = lab.locator("[data-sens]");
  await expect(ex).toHaveAttribute("data-sens", "investment|p2|0.269|Bonds|24.94");
  await expect(ex).toContainText("Stocks stays best until P(Recession) reaches 0.269");
  await ex.getByRole("combobox", { name: /^input/ }).selectOption("o00");
  await expect(ex).toHaveAttribute("data-sens", "investment|o00|91.67|Bonds|12.00");
  await expect(ex).toContainText("outside this input's range");
  await ex.getByRole("combobox", { name: /^decision/ }).selectOption("medical");
  await expect(ex).toHaveAttribute("data-sens", "medical|o01|-20.00|Don't treat|27.00");
  await expect(lab.locator("[data-sens-table]")).toHaveAttribute("data-sens-table", /^p2:24\.94\/0\.269;p0:22\.57\/0\.217;o01:18\.50\/13\.00;o00:12\.00\/91\.67;/);
});

test("the Planning Lab regresses a goal by hand and prunes subgoals no reachable state satisfies", async ({ page }) => {
  await page.goto("/planning");
  const lab = page.locator("[data-reg-lab]");
  await lab.scrollIntoViewIfNeeded();
  const step = lab.locator("[data-reg-step]");
  await expect(step).toHaveAttribute("data-reg-step", "sussman|0|On(A,B),On(B,C)|4/0|3");
  await expect(lab.locator("[data-reg-table]")).toHaveCount(0);
  await expect(async () => {
    await step.getByRole("button", { name: "Move(A, Table, B)", exact: true }).click();
    await expect(step).toHaveAttribute("data-reg-step", /^sussman\|1\|Clear\(A\),Clear\(B\),On\(A,Table\),On\(B,C\)\|/, { timeout: 1000 });
  }).toPass();
  await step.getByRole("button", { name: "Back to the goal" }).click();
  await step.getByRole("button", { name: "Move(B, Table, C)", exact: true }).click();
  await expect(step).toContainText("never hold together");
  await expect(step).toContainText("No reachable state satisfies this subgoal");
  await lab.getByRole("button", { name: "13", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-reg-table]")).toHaveAttribute("data-reg-table", "sussman:13/225/13;tower4:32/21547/33;onegoal5:47/1628/253;robot:5/5/5;keydoor:14/16/9;delivery:45/113/49");
});

test("the Planning Lab decomposes tasks with HTN methods and fails when a method is missing", async ({ page }) => {
  await page.goto("/planning");
  const lab = page.locator("[data-htn-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-htn]");
  await expect(ex).toHaveAttribute("data-htn", "delivery|plan|7|13|14/14");
  await expect(ex).toContainText("Plan of 7 actions after 13 nodes");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after event", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-htn", "delivery|plan|7|13|1/14", { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("method carry[Depot] applies");
  await ex.getByRole("combobox", { name: /^domain/ }).selectOption("naive");
  await expect(ex).toHaveAttribute("data-htn", "naive|bound|-|200|201/201");
  await expect(ex).toContainText("Gave up after 200 nodes");
  await lab.getByRole("button", { name: "No plan at all, although a 6-action plan exists" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-htn-table]")).toHaveAttribute("data-htn-table", "delivery:plan/7/13/45/6/15;nostay:none/-/1/45/6/12;naive:bound/-/200/5/2/11;route:plan/2/5/5/2/5");
});

test("the Multi-Agent Lab runs deferred acceptance from either side and finds a receiver's profitable lie", async ({ page }) => {
  await page.goto("/multi-agent");
  const tab = page.getByRole("button", { name: "Stable matching", exact: true });
  await tab.scrollIntoViewIfNeeded();
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-match-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-match-lab]");
  const ex = lab.locator("[data-match]");
  await expect(ex).toHaveAttribute("data-match", "cycle|first|012|3|3|3");
  await ex.getByRole("combobox", { name: /^who proposes/ }).selectOption("second");
  await expect(ex).toHaveAttribute("data-match", "cycle|second|201|3|3|3");
  await ex.getByRole("combobox", { name: /^preferences/ }).selectOption("lie");
  await expect(ex).toHaveAttribute("data-match", "lie|second|021|5|5|2");
  await ex.getByRole("combobox", { name: /^who proposes/ }).selectOption("first");
  await expect(ex).toHaveAttribute("data-match", "lie|first|120|4|4|2");
  await ex.getByRole("slider", { name: "after proposal", exact: true }).fill("3");
  await expect(ex).toHaveAttribute("data-match", "lie|first|120|4|3|2");
  await expect(ex).toContainText("who prefers them to B");
  await lab.getByRole("button", { name: "Each gets their last choice" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-match-table]")).toHaveAttribute("data-match-table", "cycle:3/3-9/9-3/0;lie:2/4-7/6-5/1;random:2/8-11/10-6/1");
  await expect(lab.locator("[data-match-batch]")).toHaveAttribute("data-match-batch", "3:141/1.34/7/0;4:133/1.445/8/0;5:94/1.735/20/0");
});

test("the Logic Lab explains observations by abduction and compares them with consistency-based diagnoses", async ({ page }) => {
  await page.goto("/logic");
  const tab = page.getByRole("button", { name: "Diagnosis with assumables" });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-abduce-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-abduce-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-abduce]");
  await expect(ex).toHaveAttribute("data-abduce", "up-up-dark-lit|s1;l1|cb1;s1;l1|2");
  await expect(ex).toContainText("{ok_cb1, broken_cb1, ok_s2, ok_l2}");
  await ex.getByRole("combobox", { name: /^light l2/ }).selectOption("dark");
  await expect(ex).toHaveAttribute("data-abduce", /^up-up-dark-dark\|cb1;l1\+l2;s1\+l2;s1\+s2;s2\+l1\|.*\|5$/);
  await ex.getByRole("combobox", { name: /^switch s1/ }).selectOption("down");
  await ex.getByRole("combobox", { name: /^light l1/ }).selectOption("lit");
  await expect(ex).toHaveAttribute("data-abduce", /\|0$/);
  await lab.getByRole("button", { name: "s1 and l1, but not the breaker" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-abduce-table]")).toHaveAttribute("data-abduce-table", "bothDark:cb1;l1+l2;s1+l2;s1+s2;s2+l1/cb1;s1+s2;s1+l2;s2+l1;l1+l2/1;oneDark:s1;l1/cb1;s1;l1/0;switchDown:cb1;l1;s1/cb1;s1;l1/1;allWell:∅/∅/1;unseen:cb1;l1;s1/cb1;s1;l1/1");
});

test("the Multi-Agent Lab finds the leader's best commitment and compares it with Nash", async ({ page }) => {
  await page.goto("/multi-agent");
  const tab = page.getByRole("button", { name: "Commitment", exact: true });
  await tab.scrollIntoViewIfNeeded();
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-stack-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-stack-lab]");
  const ex = lab.locator("[data-stack]");
  await expect(ex).toHaveAttribute("data-stack", "commit|0.50|1|2.50|0.50|2.50|1.00");
  await ex.getByRole("slider", { name: "leader plays Up with probability", exact: true }).fill("0.6");
  await expect(ex).toHaveAttribute("data-stack", "commit|0.60|0|0.60|0.50|2.50|1.00");
  await ex.getByRole("combobox", { name: /^game/ }).selectOption("security");
  await expect(ex).toHaveAttribute("data-stack", /^security\|0\.60\|1\|-0\.60\|0\.60\|-0\.60\|-0\.67$/);
  await lab.getByRole("button", { name: "Never, when the follower breaks ties in the leader's favour" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-stack-table]")).toHaveAttribute("data-stack-table", "commit:1.00/2.00/2.50@0.50;security:-0.67/-1.00/-0.60@0.60;chicken:7.00/7.00/7.00@1.00;prisoners:1.00/1.00/1.00@0.00;pennies:0.00/-1.00/0.00@0.50");
});

test("the Search Lab steps through recursive best-first search and compares memory-bounded searches", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-rbfs-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-rbfs]");
  await expect(ex).toHaveAttribute("data-rbfs", "1|1/73|1|28|26");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after event", exact: true }).fill("2");
    await expect(ex).toHaveAttribute("data-rbfs", /^1\|2\/73\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("best alternative");
  await ex.getByRole("slider", { name: "after event", exact: true }).fill("73");
  await expect(ex).toHaveAttribute("data-rbfs", "1|73/73|13|28|26");
  await expect(ex).toContainText("Goal reached at depth 12");
  await ex.getByRole("combobox", { name: /^puzzle/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-rbfs", "0|1/23|1|10|10");
  await lab.getByRole("button", { name: "About 40" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-memory-table]")).toHaveAttribute("data-memory-table", /^8:9\.8\/20\.6\/11\.6\/9\/9\.5\/17\.4;.*;24:791\.8\/1272\.5\/2147\.3\/25\/2118\.2\/47\.6$/);
});

test("the Constraint Satisfaction Lab steps through path consistency and compares it with arc consistency", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-pc-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-pc]");
  await expect(ex).toHaveAttribute("data-pc", "cycle5|1/9|2,4,4,2,2,4,4,2,4,2");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after revision", exact: true }).fill("9");
    await expect(ex).toHaveAttribute("data-pc", "cycle5|9/9|2,2,0,2,2,4,4,2,4,2", { timeout: 1000 });
  }).toPass();
  await expect(ex.locator("[data-pc-verdict]")).toHaveAttribute("data-pc-verdict", "empty");
  await expect(ex).toContainText("R(A,D) is empty");
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("queens4");
  await expect(ex).toHaveAttribute("data-pc", /^queens4\|1\/22\|/);
  await lab.getByRole("button", { name: "Removes nothing at all" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-pc-table]")).toHaveAttribute("data-pc-table", "triangle:0/2/6/1/0;cycle5:0/6/10/1/0;chain:6/19/6/0/4;k4:0/0/0/0/0;queens4:0/32/8/0/2;australia:0/0/0/0/18;queens5:0/40/0/0/10");
});

test("the Multi-Agent Lab averages marginal contributions into the Shapley value and checks the core", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Cooperative games", exact: true }).click();
  const lab = page.locator("[data-shapley-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-shapley]");
  await expect(ex).toHaveAttribute("data-shapley", "glove|1/6|0,1,0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after order", exact: true }).fill("6");
    await expect(ex).toHaveAttribute("data-shapley", "glove|6/6|2/3,1/6,1/6", { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("Not in the core: {L,R1} gets 5/6 but can make 1 on its own");
  await ex.getByRole("combobox", { name: /^game/ }).selectOption("majority");
  await expect(ex).toHaveAttribute("data-shapley", "majority|1/6|0,1,0");
  await lab.getByRole("button", { name: "2/3", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-shapley-table]")).toHaveAttribute("data-shapley-table", "glove:2/3, 1/6, 1/6|✗✗✗|core;airport:1/3, 5/6, 11/6|✓✓✓|core;voting:2/3, 1/6, 1/6|✗✗✗|core;majority:1/3, 1/3, 1/3|✗✗✗|empty;gloves4:1/2, 1/2, 1/2, 1/2|✓✓✓|core");
});

test("the Decision Theory Lab compares rules for deciding without probabilities", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-ignorance-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ignorance]");
  await expect(ex).toHaveAttribute("data-ignorance", "investment|0.5|1=2,0,1,1,1");
  await expect(async () => {
    await ex.getByRole("slider", { name: "optimism α", exact: true }).fill("0.6");
    await expect(ex).toHaveAttribute("data-ignorance", "investment|0.6|1=2,0,0,1,1", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("spinbutton", { name: "Stocks, Recession", exact: true }).fill("-20");
  await expect(ex).toHaveAttribute("data-ignorance", "investment|0.6|1=2,0,0,0,0");
  await ex.getByRole("combobox", { name: /^decision/ }).selectOption("threePlans");
  await expect(ex).toHaveAttribute("data-ignorance", "threePlans|0.6|1,2,2,1,2");
  await expect(ex.locator("[data-hurwicz-segments]")).toHaveAttribute("data-hurwicz-segments", "1@0.000,2@0.250");
  await lab.getByRole("button", { name: "B", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ignorance-table]")).toHaveAttribute("data-ignorance-table", "investment:1=2,0,1,1,1|0.529;research:1,0,0,0,0|0.300;information:1,0,0,0,0|0.400;medical:0,0,0,0,0|;twoPlans:1,0,0,0,0|0.333;threePlans:1,2,2,1,2|0.250");
});

test("the Bayesian Universe passes belief propagation messages and compares loopy beliefs with exact ones", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-bp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-bp]");
  await expect(ex).toHaveAttribute("data-bp", "burglary|1/18|-,-,-,-,-");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after message", exact: true }).fill("17");
    await ex.getByRole("slider", { name: "after message", exact: true }).fill("18");
    await expect(ex).toHaveAttribute("data-bp", "burglary|18/18|0.284,0.176,0.761,1.000,1.000", { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("Every belief matches enumeration exactly");
  const loopy = lab.locator("[data-loopy]");
  await expect(loopy).toHaveAttribute("data-loopy", "credit|Default|20|0.5899|0.5859");
  await loopy.getByRole("combobox", { name: /^variable/ }).selectOption("Economy");
  await expect(loopy).toHaveAttribute("data-loopy", "credit|Economy|20|0.6123|0.6123");
  await loopy.getByRole("combobox", { name: /^network/ }).selectOption("diamond");
  await expect(loopy).toHaveAttribute("data-loopy", "diamond|A|69|0.8147|0.9050");
  await lab.getByRole("button", { name: "Within 0.01, but not exact" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-bp-table]")).toHaveAttribute("data-bp-table", "burglary:0/6/0.0000/Earthquake;medical:0/5/0.0000/Test2;chain:0/6/0.0000/Y;credit:1/20/0.0039/Default;diamond:1/69/0.0908/C");
});

test("the Bayesian Universe learns a naive Bayes classifier and shows a copied word counted twice", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-nb-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-nb]");
  await expect(ex).toHaveAttribute("data-nb", "independent|200|0100|0.681|0.681");
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("copied");
  await expect(ex).toHaveAttribute("data-nb", "copied|200|01001|0.911|0.681");
  await expect(ex).toContainText("multiplies in the same evidence a second time");
  await ex.getByRole("combobox", { name: /^training examples/ }).selectOption("5000");
  await expect(ex).toHaveAttribute("data-nb", /^copied\|5000\|01001\|/);
  await ex.getByRole("checkbox", { name: "offer", exact: true }).check();
  await expect(ex).toHaveAttribute("data-nb", /^copied\|5000\|11001\|/);
  await lab.getByRole("button", { name: "It rises well above the true value" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-nb-table]")).toHaveAttribute("data-nb-table", /independent-5000:0\.868\/0\.006;.*copied-5000:0\.830\/0\.098$/);
});

test("the Bayesian Universe grows a decision tree by information gain and compares it with naive Bayes", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-dtree-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-dtree]");
  await expect(ex).toHaveAttribute("data-dtree", /^independent\|200\|2\|free\|4\|0\.\d{3}$/);
  await expect(async () => {
    await ex.getByRole("slider", { name: "depth limit", exact: true }).fill("4");
    await expect(ex).toHaveAttribute("data-dtree", /^independent\|200\|4\|free\|11\|/, { timeout: 1000 });
  }).toPass();
  const acc = (await ex.getAttribute("data-dtree"))!.split("|")[5];
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("copied");
  await expect(ex).toHaveAttribute("data-dtree", `copied|200|4|free|11|${acc}`);
  await expect(ex).toContainText("on a tie the word listed first is taken");
  await lab.getByRole("button", { name: "Nothing changes" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-dtree-table]")).toHaveAttribute("data-dtree-table", /independent-5000:0\.805\/0\.819\/0\.86\d\/0\.866\/0\.868;.*copied-5000:0\.805\/0\.819\/0\.86\d\/0\.866\/0\.830$/);
});

test("the Bayesian Universe trains logistic regression by gradient descent and compares it with naive Bayes and a tree", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-logit-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-logit]");
  await expect(ex).toHaveAttribute("data-logit", "independent|200|2000|-2.153,2.147,3.605,-2.348,-1.178|0.2714");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after epoch", exact: true }).fill("0");
    await expect(ex).toHaveAttribute("data-logit", "independent|200|0|0.000,0.000,0.000,0.000,0.000|0.6931", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "after epoch", exact: true }).fill("2000");
    await expect(ex).toHaveAttribute("data-logit", /\|2000\|/, { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("copied");
  await expect(ex).toHaveAttribute("data-logit", "copied|200|2000|-2.199,2.178,1.861,-2.399,-1.205,1.861|0.2680");
  await expect(ex).toContainText("1.861 each");
  await lab.getByRole("button", { name: "Equal weights, adding up to about the single word's weight" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-logit-table]")).toHaveAttribute("data-logit-table", /independent-5000:0\.868\/0\.868\/0\.866;.*copied-5000:0\.868\/0\.830\/0\.866$/);
});

test("the Bayesian Universe steps through perceptron updates and shows it cycling when the labels cannot be separated", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-perceptron-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-perceptron]");
  await expect(ex).toHaveAttribute("data-perceptron", "clean|200|41|-3,5,5,-3,-3|4|none");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after update", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-perceptron", /^clean\|200\|1\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("update 1 of 41: epoch 1, example 1");
  await ex.getByRole("combobox", { name: /^labels/ }).selectOption("noFree");
  await expect(ex).toHaveAttribute("data-perceptron", "noFree|200|1709|1,4,-2,-2|never|1+1");
  await expect(ex).toContainText("making 34 mistakes every epoch");
  await lab.getByRole("button", { name: "It never settles: the same mistakes and weights come round again every epoch" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-perceptron-table]")).toHaveAttribute("data-perceptron-table", /^clean-10:10\/.*clean-5000:10\/1\.000\/1\.000\/0\.995;.*noisy-5000:0\/0\.8\d\d\/0\.868\/0\.868$/);
});

test("the Bayesian Universe steps through k-means from a random start and compares many starts", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-kmeans-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-kmeans]");
  await expect(ex).toHaveAttribute("data-kmeans", "four|4|3|9/9|44.882|20,22,20,18");
  await expect(async () => {
    await ex.getByRole("slider", { name: "random start", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-kmeans", /^four\|4\|1\|(\d+)\/\1\|75\.019\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("so k-means stops here with sum of squares 75.02");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after step", exact: true }).fill("0");
    await expect(ex).toHaveAttribute("data-kmeans", /^four\|4\|1\|0\/\d+\|-\|0,0,0,0$/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("Start 1: 4 data points chosen at random become the centroids.");
  await lab.getByRole("button", { name: "Many different clusterings, some far worse than the best" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-kmeans-table]")).toHaveAttribute("data-kmeans-table", /four-4:44\.88\/410\.88\/21\/53\/25;/);
});

test("the Bayesian Universe steps through EM for a Gaussian mixture and compares it with k-means", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-em-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-em]");
  await expect(ex).toHaveAttribute("data-em", "uneven|3|29|8/8|-239.678|50,10,10");
  await expect(ex).toContainText("the log-likelihood is -239.417");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after iteration", exact: true }).fill("0");
    await expect(ex).toHaveAttribute("data-em", /^uneven\|3\|29\|0\/8\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("Start 29: the means are 3 data points chosen at random");
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("four");
  await expect(ex).toHaveAttribute("data-em", /^four\|3\|29\|(\d+)\/\1\|/);
  await lab.getByRole("button", { name: "EM gets all 70; k-means puts 2 points of the wide group into the small groups" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-em-table]")).toHaveAttribute("data-em-table", "three:76/84/1.000/1.000;four:53/22/0.975/0.713;uneven:62/32/0.971/1.000");
});

test("the Search Laboratory steps through SMA* with a memory limit and shows it failing when no solution fits", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-sma-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sma]");
  await expect(ex).toHaveAttribute("data-sma", /^0\|9\|14\/14\|8\|14\|6\|\d+$/);
  await expect(ex).toContainText("finds a solution of 8 slides after 14 generated nodes and 6 deletions");
  await expect(async () => {
    await ex.getByRole("slider", { name: "memory limit (nodes)", exact: true }).fill("8");
    await expect(ex).toHaveAttribute("data-sma", /^0\|8\|391\/391\|∞\|391\|384\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("reports failure after 391 generated nodes and 384 deletions");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after step", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-sma", /^0\|8\|1\/391\|/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("step 1: the open node at depth 0 with f = 8");
  await lab.getByRole("button", { name: "Failure: no solution fits in memory" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sma-table]")).toHaveAttribute("data-sma-table", "8:20.6/18.9/16.1/16/10/0;12:33.1/37.5/27.6/27.6/10/0;16:208.3/318.4/359.9/294.9/10/0;20:560.2/956.9/1209.2/1007.3/0/10;24:1272.5/3517.2/3556.8/3377.5/0/10");
});

test("the Bayesian Universe classifies a query by its k nearest neighbours and compares training with fresh accuracy", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-knn-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-knn]");
  await expect(ex).toHaveAttribute("data-knn", /^overlap\|1\|5\.00,5\.00\|[01],[01]\|[01]\|1\.0000\/0\.8100\/0\.7525$/);
  await expect(async () => {
    await ex.getByRole("slider", { name: "neighbours k", exact: true }).fill("9");
    await expect(ex).toHaveAttribute("data-knn", /^overlap\|9\|5\.00,5\.00\|\d,\d\|[01]\|0\.8000\/0\.7600\/0\.8025$/, { timeout: 1000 });
  }).toPass();
  await expect(ex).toContainText("k = 9: training accuracy 80.0%, leave-one-out 76.0%, fresh points 80.3%");
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("uneven");
  await expect(ex).toHaveAttribute("data-knn", /^uneven\|9\|/);
  await lab.getByRole("button", { name: "About 75%: training accuracy at k = 1 is guaranteed and says nothing" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-knn-table]")).toHaveAttribute("data-knn-table", /uneven-25:71\.4%\/71\.4%\/71\.4%;overlap-1:100\.0%\/81\.0%\/75\.3%;/);
});

test("the Bayesian Universe steps through AdaBoost rounds and compares training with fresh accuracy", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-boost-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-boost]");
  await expect(ex).toHaveAttribute("data-boost", /^box\|27\|.*\|1\.0000\/0\.9775$/);
  await expect(ex).toContainText("From round 27 on, every training point stays correct.");
  await expect(async () => {
    await ex.getByRole("slider", { name: "round", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-boost", /^box\|1\|0:-0\.420:-1\|0\.130\|0\.95[01]\|0\.8700\/0\.8400$/, { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("overlap");
  await expect(ex).toHaveAttribute("data-boost", /^overlap\|1\|0:4\.560:1\|0\.120\|/);
  await lab.getByRole("button", { name: "It rises a little more, then levels off" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-boost-table]")).toHaveAttribute("data-boost-table", /box-200:100\.00%\/98\.75%\/0\.120;.*overlap-200:100\.00%\/82\.50%\/0\.011$/);
});

test("the MDP lab runs RTDP trials and compares their backups with value iteration", async ({ page }) => {
  await page.goto("/mdp");
  const lab = page.locator("[data-rtdp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-rtdp]");
  await expect(ex).toHaveAttribute("data-rtdp", "classic|distance|1|1|7|7|0.4834|4|67");
  await expect(async () => {
    await ex.getByRole("slider", { name: "trial", exact: true }).fill("100");
    await expect(ex).toHaveAttribute("data-rtdp", "classic|distance|1|100|8|638|0.3509|0|67", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^grid/ }).selectOption("room");
  await expect(ex).toHaveAttribute("data-rtdp", "room|distance|1|100|8|624|0.5555|81|73");
  await expect(ex).toContainText("81 of the 92 states have never been backed up");
  await lab.getByRole("button", { name: "More than 70" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-rtdp-table]")).toHaveAttribute("data-rtdp-table", /^classic:distance:90\|72\|65\.5\|20\|0-0;.*room:distance:1012\|644\|64\|20\|74-81;room:loose:1012\|5060\|5455\|20\|0-0$/);
});

test("the Bayesian Universe bags decision trees and compares fresh with out-of-bag accuracy", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-bag-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-bag]");
  await expect(ex).toHaveAttribute("data-bag", "box|full|1|1|67|9|0.9225|1.0000");
  await expect(async () => {
    await ex.getByRole("slider", { name: "trees", exact: true }).fill("100");
    await expect(ex).toHaveAttribute("data-bag", "box|full|1|100|60|5|0.9375|0.9600", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^data/ }).selectOption("diagonal");
  await expect(ex).toHaveAttribute("data-bag", "diagonal|full|1|100|60|6|0.9150|0.9000");
  await ex.getByRole("combobox", { name: /^tree depth/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-bag", /^diagonal\|1\|1\|100\|60\|2\|/);
  await lab.getByRole("button", { name: "The full-depth trees: their mistakes differ from sample to sample" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-bag-table]")).toHaveAttribute("data-bag-table", /^box-1:84\.00%\/84\.00%\/84\.00%\/84\.00%\/87\.00%;.*diagonal-full:87\.50%\/89\.45%\/93\.75%\/92\.10%\/89\.80%;.*overlap-full:82\.75%\/79\.55%\/84\.95%\/84\.65%\/83\.00%$/);
});

test("the Bayesian Universe splits test error into bias and variance", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-bv-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-bv]");
  await expect(ex).toHaveAttribute("data-bv", "tree|1|0.0686|0.0533|0.2120|0.1597");
  await expect(async () => {
    await ex.getByRole("slider", { name: "complexity", exact: true }).fill("2");
    await ex.getByRole("slider", { name: "complexity", exact: true }).fill("3");
    await expect(ex).toHaveAttribute("data-bv", "tree|3|0.0036|0.0695|0.1631|0.0532", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^learner/ }).selectOption("knn");
  await expect(ex).toHaveAttribute("data-bv", "knn|15|0.0872|0.0291|0.2063|0.1774");
  await lab.getByRole("button", { name: "Depth 3", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-bv-table]")).toHaveAttribute("data-bv-table", /^tree-0:0\.5677\/0\.5000\/0\.0193\/0\.6093;.*tree-3:0\.0532\/0\.0036\/0\.0695\/0\.1631;.*knn-1:0\.0000\/0\.0016\/0\.1029\/0\.1945$/);
});

test("the Bayesian Universe steps through a Metropolis-Hastings chain and compares proposal widths", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-mh-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mh]");
  await expect(ex).toHaveAttribute("data-mh", "coin|0.05|1|1|0.500|0.512|1.000|1|0.8804|135.6");
  await expect(async () => {
    await ex.getByRole("slider", { name: "step", exact: true }).fill("199");
    await ex.getByRole("slider", { name: "step", exact: true }).fill("200");
    await expect(ex).toHaveAttribute("data-mh", "coin|0.05|1|200|0.551|0.516|0.786|1|0.8804|135.6", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^target/ }).selectOption("modes");
  await expect(ex).toHaveAttribute("data-mh", "modes|0.5|1|200|-4.038|-4.398|0.645|1|0.8472|11.8");
  await expect(ex).toContainText("of the samples are in the right-hand mode");
  await lab.getByRole("button", { name: "w = 0.2", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mh-table]")).toHaveAttribute("data-mh-table", /^coin-0\.01:0\.9755\/12\.3\/.*coin-0\.2:0\.5965\/966\.5\/.*modes-0\.1:0\.9680\/13\.3\/3\.5444\/0\.1067;.*modes-10:0\.2085\/507\.4\/0\.1028\/0\.6957$/);
});

test("the Bayesian Universe steps through a Kalman filter and compares it with a particle filter", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-kf-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-kf]");
  await expect(ex).toHaveAttribute("data-kf", "0.1|1|1|-1.481|0.5238|-0.776|0.5238|0.4501|0.9611");
  await expect(async () => {
    await ex.getByRole("slider", { name: "step", exact: true }).fill("50");
    await expect(ex).toHaveAttribute("data-kf", "0.1|1|50|0.849|0.2702|0.367|0.2702|0.4501|0.9611", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^motion noise/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-kf", "0|1|50|1.449|0.0196|0.453|0.0196|0.1983|0.9611");
  await lab.getByRole("button", { name: "It settles at a positive value and stays there" }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-kf-table]")).toHaveAttribute("data-kf-table", "0:0.0000/0.2318/0.9936/0.2598/2.4;0.01:0.0951/0.3285/0.9936/0.3476/63.5;0.1:0.2702/0.4958/0.9936/0.5068/61.1;1:0.6180/0.7494/0.9936/0.7600/50.3;10:0.9161/0.9343/0.9936/0.9788/28.8");
});

test("the Decision Theory lab compares the value of information with the value of control", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-control-lab]");
  await lab.scrollIntoViewIfNeeded();
  await lab.getByRole("button", { name: "Setting it", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const ex = lab.locator("[data-control]");
  await expect(ex).toHaveAttribute("data-control", "0.10|0.90|0.20|2|92.500|97.000|100.000|4.500|7.500");
  await expect(async () => {
    await ex.getByRole("slider", { name: "P(disease)", exact: true }).fill("0.3");
    await expect(ex).toHaveAttribute("data-control", "0.30|0.90|0.20|2|85.500|91.000|100.000|5.500|14.500", { timeout: 1000 });
  }).toPass();
  await expect(lab.locator("[data-control-table]")).toHaveAttribute("data-control-table", /^default-0\.01:99\.00\/0\.70\/1\.00\/0\.00;.*default-0\.1:92\.50\/4\.50\/7\.50\/4\.50;.*accurate-0\.5:82\.60\/2\.40\/17\.40\/4\.60$/);
});

test("the Bayesian Universe learns a network's structure by scoring every graph", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-structure-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-structure]");
  await expect(ex).toHaveAttribute("data-structure", "chain|100|1|A→B, A→C, B→C|A→B, B→C|A→B, B→C|-188.46|-199.97|1");
  await expect(ex.locator("tbody tr")).toHaveCount(25);
  await ex.getByRole("combobox", { name: /^true network/ }).selectOption("collider");
  await expect(ex).toHaveAttribute("data-structure", /^collider\|100\|1\|A→B, A→C, B→C\|C→A, B→C\|C→A, B→C\|-\d+\.\d\d\|-\d+\.\d\d\|4$/);
  await ex.getByRole("combobox", { name: /^cases N/ }).selectOption("500");
  await expect(ex).toHaveAttribute("data-structure", /^collider\|500\|1\|[^|]+\|[^|]+\|A→C, B→C\|-\d+\.\d\d\|-\d+\.\d\d\|1$/);
  await lab.getByRole("button", { name: "BIC: a penalty of (ln N)/2 per parameter", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-structure-table]")).toHaveAttribute("data-structure-table", /^chain-20:0\/6\/6\/10\/1;.*collider-500:0\/20\/20\/0\/0;.*weak-5000:0\/16\/20\/0\/4$/);
});

test("the Reinforcement Learning Lab learns Q-values with linear features instead of a table", async ({ page }) => {
  await page.goto("/reinforcement");
  const tab = page.getByRole("button", { name: "Gridworld Q-learning" });
  await expect(async () => {
    await tab.last().click();
    await expect(page.locator("[data-approx-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-approx-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-approx]");
  await expect(ex).toHaveAttribute("data-approx", "open|rowcol|25|1|-10|-9.82|S");
  await ex.getByRole("combobox", { name: /^features/ }).selectOption("table");
  await expect(ex).toHaveAttribute("data-approx", "open|table|25|1|-50|-5.63|E");
  await ex.getByRole("combobox", { name: /^grid/ }).selectOption("wall");
  await ex.getByRole("combobox", { name: /^features/ }).selectOption("coords");
  await expect(ex).toHaveAttribute("data-approx", "wall|coords|25|1|-50|-576.94|W");
  await lab.getByRole("button", { name: "Much sooner, by 25: one step teaches every cell in the same row and column", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-approx-table]")).toHaveAttribute("data-approx-table", "open-table:0/1/1/8/10/10|499.8|0.2;open-rowcol:3/10/10/10/10/10|499.8|0.0;open-coords:0/0/0/0/0/0|0.0|0.0;wall-table:0/0/1/8/10/10|500.0|0.0;wall-rowcol:0/6/6/7/6/7|499.8|36.4;wall-coords:0/0/0/0/0/0|0.0|0.0");
});

test("the Bayesian Universe compares elimination orders for variable elimination", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-elim-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-elim]");
  await expect(ex).toHaveAttribute("data-elim", "ladder|default|Y5,X6,Y4,X5,Y3,X4,Y2,X3,Y1,X2,X1|5|220|0.5918");
  await ex.getByRole("combobox", { name: /^elimination order/ }).selectOption("minFill");
  await expect(ex).toHaveAttribute("data-elim", "ladder|minFill|X1,Y1,X2,Y2,X3,Y3,X4,Y4,X5,X6,Y5|3|84|0.5918");
  await ex.getByRole("combobox", { name: /^network and query/ }).selectOption("star");
  await ex.getByRole("combobox", { name: /^elimination order/ }).selectOption("maxDegree");
  await expect(ex).toHaveAttribute("data-elim", "star|maxDegree|Hub,C2,C3,C4,C5,C6,C7,C8|9|1020|0.3400");
  await expect(ex.locator("tbody tr")).toHaveCount(8);
  await lab.getByRole("button", { name: "3", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-elim-table]")).toHaveAttribute("data-elim-table", "burglary:3/12,3/12,3/12,3/12,3/12;credit:3/20,3/20,3/20,4/28,3/20;star:2/32,2/32,2/32,9/1020,2/32;ladder:5/220,3/84,3/84,8/988,3/84;grid:6/332,4/140,4/140,9/2172,4/148");
});

test("the Constraint Satisfaction Lab solves problems by domain splitting with arc consistency", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-split-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-split]");
  await expect(ex).toHaveAttribute("data-split", "queens4|1/4|split|Q1|4,4,4,4|solved");
  const slider = ex.getByRole("slider", { name: "node", exact: true });
  await expect(async () => {
    await slider.fill("3");
    await expect(ex).toHaveAttribute("data-split", "queens4|3/4|fail|-|1,1,1,0|solved", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await slider.fill("4");
    await expect(ex).toHaveAttribute("data-split", "queens4|4/4|solution|-|1,1,1,1|solved", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("australia2");
  await expect(ex).toHaveAttribute("data-split", "australia2|1/3|split|WA|2,2,2,2,2,2,2|none");
  await lab.getByRole("button", { name: "Fewer: 25", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-split-table]")).toHaveAttribute("data-split-table", "australia:6/133,7/32,7/15;australia2:3/64,4/12,4/10;schedule:9/183,6/37,6/20;queens4:4/157,8/48,8/36;queens8:25/3392,88/1128,113/2438;queens12:65/14329,193/3652,261/11755");
});

test("the Multi-Agent Lab compares depth-limited minimax with exact minimax", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Game tree: minimax & alpha-beta", exact: true }).click();
  const lab = page.locator("[data-dl-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-dl]");
  await expect(ex).toHaveAttribute("data-dl", "corner|2|4|optimal|4|56|65");
  const slider = ex.getByRole("slider", { name: "depth limit (plies)", exact: true });
  await expect(async () => {
    await slider.fill("4");
    await expect(ex).toHaveAttribute("data-dl", "corner|4|2|not|2,4,6,8|1500|2081", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await slider.fill("6");
    await expect(ex).toHaveAttribute("data-dl", "corner|6|4|optimal|4|10656|24425", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^position/ }).selectOption("fork");
  await expect(ex).toHaveAttribute("data-dl", "fork|6|1|optimal|1,3,5,7|0|1053");
  await lab.getByRole("button", { name: "Some deeper limits lose while shallower ones draw", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-dl-table]")).toHaveAttribute("data-dl-table", "1:3986/draw/draw/74/10/16 2:4297/draw/draw/90/8/2 3:4420/draw/draw/94/4/2 4:4483/draw/X/77/10/13 5:4506/draw/X/79/7/14 6:4520/draw/draw/91/9/0 7:4520/draw/draw/83/17/0 8:4520/draw/draw/83/17/0 9:4520/draw/draw/83/17/0");
});

test("the Constraint Satisfaction Lab compares tabu search with hill climbing and restarts", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-tabu-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-tabu]");
  await expect(ex).toHaveAttribute("data-tabu", /^1\|0\|0\/60\|\d+\|\d+\|-\|5\|$/);
  const step = ex.getByRole("slider", { name: "step", exact: true });
  await expect(async () => {
    await step.fill("5");
    await expect(ex).toHaveAttribute("data-tabu", /^1\|0\|5\/60\|2\|2\|-\|5\|$/, { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^tabu tenure/ }).selectOption("10");
  await expect(ex).toHaveAttribute("data-tabu", /^1\|10\|0\/16\|\d+\|\d+\|16\|-\|$/);
  await expect(async () => {
    await step.fill("16");
    await expect(ex).toHaveAttribute("data-tabu", /^1\|10\|16\/16\|0\|0\|16\|-\|/, { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Tabu search solves more boards", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-tabu-table]")).toHaveAttribute("data-tabu-table", "hill:7/2 restarts:50/38 tabu0:15/6 tabu1:27/18 tabu2:36/22 tabu5:47/49 tabu10:50/50 tabu20:50/50");
});

test("the Multi-Agent Lab compares move orders for alpha-beta pruning", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Game tree: minimax & alpha-beta", exact: true }).click();
  const lab = page.locator("[data-order-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-order]");
  await expect(ex).toHaveAttribute("data-order", "corner|natural|2338|1014|1,2,3,4,5,6,7,8|6");
  await ex.getByRole("combobox", { name: /^move order/ }).selectOption("heuristic");
  await expect(ex).toHaveAttribute("data-order", "corner|heuristic|1073|468|4,2,6,8,1,3,5,7|7");
  await ex.getByRole("combobox", { name: /^position/ }).selectOption("empty");
  await expect(ex).toHaveAttribute("data-order", "empty|heuristic|5535|2280|4,0,2,6,8,1,3,5,7|8");
  await lab.getByRole("button", { name: "Under 5%", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-order-table]")).toHaveAttribute("data-order-table", "0:549946/18297/5535/2312/198837 1:549945/30709/13085/5943/233371 2:549936/61578/37963/19706/288188 3:274932/67150/47065/23867/182190");
});

test("the Constraint Satisfaction Lab solves problems by variable elimination", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-cspelim-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cspelim]");
  await expect(ex).toHaveAttribute("data-cspelim", "australia|given|1/7|WA|12|9|solvable");
  const step = ex.getByRole("slider", { name: "step", exact: true });
  await expect(async () => {
    await step.fill("3");
    await expect(ex).toHaveAttribute("data-cspelim", "australia|given|3/7|SA|24|21|solvable", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^elimination order/ }).selectOption("maxDegree");
  await expect(ex).toHaveAttribute("data-cspelim", "australia|maxDegree|1/7|SA|96|93|solvable");
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("australia2");
  await expect(ex).toHaveAttribute("data-cspelim", "australia2|maxDegree|1/7|SA|2|2|none");
  await lab.getByRole("button", { name: "Eight times or more", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-cspelim-table]")).toHaveAttribute("data-cspelim-table", "australia:24/72,12/60,12/60,96/192 australia2:2/4,2/4,2/4,2/4 schedule:162/262,36/109,36/105,180/475 queens4:28/38,28/38,28/38,28/38 queens6:5768/6616,5768/6616,5768/6616,5768/6616");
});

test("the Planning Lab plans by solving a CSP for each horizon", async ({ page }) => {
  await page.goto("/planning");
  const lab = page.locator("[data-plancsp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-plancsp]");
  await expect(ex).toHaveAttribute("data-plancsp", "robot|2|17|26|plan|23");
  const slider = ex.getByRole("slider", { name: "horizon k", exact: true });
  await expect(async () => {
    await slider.fill("1");
    await expect(ex).toHaveAttribute("data-plancsp", "robot|1|11|16|none|6", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("key");
  await expect(ex).toHaveAttribute("data-plancsp", "key|6|62|93|plan|159");
  await expect(lab.getByText("0: Go(Start→Shelf) · 1: PickUpKey")).toBeVisible();
  await lab.getByRole("button", { name: "As much or more", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-plancsp-table]")).toHaveAttribute("data-plancsp-table", "sussman:3/51/86/126/49 robot:2/17/26/23/6 key:6/62/93/159/292 delivery:6/83/145/1475/1238");
});

test("the Decision Lab compares myopic and planned sequences of tests", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-voiseq-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-voiseq]");
  await expect(ex).toHaveAttribute("data-voiseq", "0.04|0.80|1.0|3|-4.000|-4.000|-3.304|1.224");
  const slider = ex.getByRole("slider", { name: "P(sick)", exact: true });
  await expect(async () => {
    await slider.fill("0.3");
    await expect(ex).toHaveAttribute("data-voiseq", "0.30|0.80|1.0|3|-10.000|-10.000|-8.220|1.620", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Yes: a planned sequence is worth more than it costs", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-voiseq-table]")).toHaveAttribute("data-voiseq-table", "0.02@0.5 0.08@0.5 0.15@0.5 0.3@0.5 0.04@1 0.15@1 0.3@1 0.08@2 0.3@2");
});

test("the Reinforcement Learning Lab compares batch TD with batch Monte Carlo", async ({ page }) => {
  await page.goto("/reinforcement");
  const tab = page.getByRole("button", { name: "TD vs Monte Carlo prediction", exact: true });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-batch-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-batch-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-batch]");
  await expect(ex).toHaveAttribute("data-batch", "two|5|0.600,0.600|0.000,0.600|0.000,0.600|178");
  await ex.getByRole("combobox", { name: /^episodes/ }).selectOption("fork");
  await expect(ex).toHaveAttribute("data-batch", "fork|5|0.400,0.400,0.400|1.000,0.400,0.000|1.000,0.400,0.000|178");
  await ex.getByRole("textbox", { name: "episodes, one per line" }).fill("X 0 Y 1\nX 0 Y 0\nY 1\nY 1\nY 1\nY 0");
  await expect(ex).toHaveAttribute("data-batch", /^custom\|6\|0\.667,0\.667\|0\.500,0\.667\|0\.500,0\.667\|/);
  await ex.getByRole("textbox", { name: "episodes, one per line" }).fill("X 0 Y");
  await expect(ex).toHaveAttribute("data-batch", "error");
  await expect(ex.getByText("line 1: each state needs a reward after it")).toBeVisible();
  await ex.getByRole("combobox", { name: /^episodes/ }).selectOption("walk");
  await expect(ex).toHaveAttribute("data-batch", "walk|1/10|0.115,0.308,0.500,0.647,0.824|0.000,0.250,0.467,0.591,0.800|0.000,0.375,0.500,0.625,0.833|394");
  await lab.getByRole("button", { name: "Batch TD(0)", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-batch-table]")).toHaveAttribute("data-batch-table", "td:0.409/0.175/0.117/0.072/0.053/0.037:0 mcEvery:0.409/0.245/0.170/0.112/0.079/0.057:23 mcFirst:0.409/0.216/0.147/0.090/0.064/0.046:25");
});

test("the Reinforcement Learning Lab estimates one policy from another with importance sampling", async ({ page }) => {
  await page.goto("/reinforcement");
  const tab = page.getByRole("button", { name: "TD vs Monte Carlo prediction", exact: true });
  await expect(async () => {
    await tab.click();
    await expect(page.locator("[data-off-lab]")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const lab = page.locator("[data-off-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-off]");
  await expect(ex).toHaveAttribute("data-off", "0.70|0.50|10|1|0.887|0.922|0.927|1.068");
  const target = ex.getByRole("slider", { name: "target π: P(right)", exact: true });
  await expect(async () => {
    await target.fill("1");
    await expect(ex).toHaveAttribute("data-off", "1.00|0.50|10|1|0.800|1.000|1.000|2.646", { timeout: 1000 });
  }).toPass();
  const behaviour = ex.getByRole("slider", { name: "behaviour b: P(right)", exact: true });
  await expect(async () => {
    await target.fill("0.5");
    await behaviour.fill("0.9");
    await expect(ex).toHaveAttribute("data-off", "0.50|0.90|10|1|0.552|1.000|0.500|inf", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("infinite", { exact: true })).toBeVisible();
  await lab.getByRole("button", { name: "Weighted importance sampling", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-off-table]")).toHaveAttribute("data-off-table", /^onpolicy10:0\.153\/0\.153\/0\/0 .* lean10:0\.339\/0\.072\/202\/0 .* always10:0\.836\/0\.000\/187\/128 .* heavy1000:0\.162\/0\.306\/11\/0$/);
});

test("the Search Lab builds conditional plans with AND-OR search", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-andor-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-andor]");
  await expect(ex).toHaveAttribute("data-andor", "corridor|2|7/5/4|12|c1:leap,c3:leap,c2:leap,c4:step");
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("door");
  await expect(ex).toHaveAttribute("data-andor", "door|2|none|7|shut:push,open:walk");
  await expect(ex.getByText("failure: no acyclic plan handles every outcome")).toBeVisible();
  const box = ex.getByRole("textbox", { name: "problem description", exact: true });
  await box.fill("start a\ngoal z\na go -> z pit");
  await expect(ex).toHaveAttribute("data-andor", "custom|1|none|3|none");
  await box.fill("start a\ngoal z\na go z");
  await expect(ex).toHaveAttribute("data-andor", "error");
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("bridge");
  await expect(ex).toHaveAttribute("data-andor", "bridge|1|3/1/3|7|bank:cross,river:swim");
  await lab.getByRole("button", { name: "The three-action detour", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-andor-table]")).toHaveAttribute("data-andor-table", "corridor:2/4/4/12/leap door:2/-/-/7/push bridge:1/3/3/7/cross trap:1/2/2/5/road");
});

test("the Decision Lab compares lotteries by stochastic dominance", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-sd-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sd]");
  await expect(ex).toHaveAttribute("data-sd", "spread|50.0|50.0|second|none|none");
  await ex.getByRole("combobox", { name: /^pair/ }).selectOption("sure40");
  await expect(ex).toHaveAttribute("data-sd", "sure40|40.0|50.0|none|none|0.0082");
  const a = ex.getByRole("textbox", { name: "lottery A", exact: true });
  await a.fill("0:0.2 100:0.8");
  await expect(ex).toHaveAttribute("data-sd", "custom|80.0|50.0|first|none|none");
  await a.fill("0:0.2 100:0.7");
  await expect(ex).toHaveAttribute("data-sd", "error");
  await expect(ex.getByText("A: the probabilities must add up to 1")).toBeVisible();
  await lab.getByRole("button", { name: "No: only agents that are risk-averse enough", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sd-table]")).toHaveAttribute("data-sd-table", "odds:first/-/- spread:second/-/- sure40:-/-/0.0082 floor:-/-/0.0064 shifted:first/-/-");
});

test("the CSP Lab breaks symmetries in n-queens and map colouring", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-sym-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sym]");
  await expect(ex).toHaveAttribute("data-sym", "queens|8|plain|92|2056|12");
  await ex.getByRole("checkbox", { name: "break the mirror symmetry" }).check();
  await expect(ex).toHaveAttribute("data-sym", "queens|8|break|46|1028|12");
  await expect(ex.getByRole("img", { name: "4 images" })).toHaveCount(1);
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("australia");
  await expect(ex).toHaveAttribute("data-sym", "map|australia|3|break|3|9|18");
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("wheel");
  await expect(ex).toHaveAttribute("data-sym", "map|wheel|3|break|0|5|0");
  await ex.getByRole("checkbox", { name: /value precedence/ }).uncheck();
  await expect(ex).toHaveAttribute("data-sym", "map|wheel|3|plain|0|27|-");
  await lab.getByRole("button", { name: "12", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sym-table]")).toHaveAttribute("data-sym-table", /^queens44:2\/16\/1\/8\/1 .* queens88:92\/2056\/46\/1028\/12 .* wheel3:0\/27\/0\/5\/0 wheel4:120\/304\/5\/14\/5$/);
});

test("the Bayesian Lab shows how a posterior depends on one CPT entry", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-cptsens-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cptsens]");
  await expect(ex).toHaveAttribute("data-cptsens", "burglary|P(Alarm | Burglary, ¬Earthquake)|0.940|0.2842|0.216");
  await ex.getByRole("combobox", { name: /^CPT entry/ }).selectOption({ label: "P(Alarm | ¬Burglary, ¬Earthquake)" });
  await expect(ex).toHaveAttribute("data-cptsens", "burglary|P(Alarm | ¬Burglary, ¬Earthquake)|0.001|0.2842|-85.576");
  await ex.getByRole("combobox", { name: /^network/ }).selectOption("medical");
  await expect(ex).toHaveAttribute("data-cptsens", "medical|P(Disease)|0.010|0.1538|13.149");
  await lab.getByRole("button", { name: "The false-alarm rate", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-cptsens-table]")).toHaveAttribute("data-cptsens-table", /^burglary:P\(Burglary\):203\.622;.*medical:P\(Test2 \| Disease\):0\.000;.*credit:P\(RiskAlert \| Default\):0\.323$/);
});

test("the MDP Lab solves a grid as a linear program", async ({ page }) => {
  await page.goto("/mdp");
  const lab = page.locator("[data-mdplp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mdplp]");
  await expect(ex).toHaveAttribute("data-mdplp", "classic|0.9|all|(1, 1)|0.5811|E|70|23|0|0");
  await ex.getByRole("combobox", { name: /^state/ }).selectOption({ label: "(1, 3)" });
  await expect(ex).toHaveAttribute("data-mdplp", "classic|0.9|all|(1, 3)|0.8896|E|70|23|0|0");
  await ex.getByRole("combobox", { name: /^grid/ }).selectOption("shortVsLong");
  await ex.getByRole("combobox", { name: /^weights/ }).selectOption("start");
  await expect(ex).toHaveAttribute("data-mdplp", "shortVsLong|0.9|start|(1, 2)|6.5610||276|39|11|18");
  await ex.getByRole("combobox", { name: /^grid/ }).selectOption("discount");
  await ex.getByRole("combobox", { name: /^weights/ }).selectOption("all");
  await ex.getByRole("combobox", { name: /^discount/ }).selectOption("0.99");
  await expect(ex).toHaveAttribute("data-mdplp", "discount|0.99|all|(1, 2)|9.7030|E|19|11|0|0");
  await lab.getByRole("button", { name: "They stay about the same", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mdplp-table]")).toHaveAttribute("data-mdplp-table", /^classic0\.5:65\/22\/14 .* riskyShortcut0\.99:152\/55\/146 .* discount0\.99:19\/11\/5$/);
});

test("the Decision Lab shows which scoring rules reward honest forecasts", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-scoring-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-scoring]");
  await expect(ex).toHaveAttribute("data-scoring", /^0\.70\|0\.90\|log:0\.70:[0-9.]+;quadratic:0\.70:0\.0400;linear:1\.00:0\.0400;spherical:0\.70:[0-9.]+$/);
  const run = lab.locator("[data-forecast]");
  await expect(run).toHaveAttribute("data-forecast", /^20\|1\|\d+\|log:\w+;quadratic:\w+;linear:extreme;spherical:\w+$/);
  await run.getByRole("combobox", { name: /^events per run/ }).selectOption("500");
  await expect(run).toHaveAttribute("data-forecast", /^500\|1\|\d+\|log:honest;quadratic:honest;linear:extreme;spherical:honest$/);
  await lab.getByRole("button", { name: "1", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-scoring-table]")).toHaveAttribute("data-scoring-table", /^0\.5log:0\.5-0\.5\/0 .* 0\.7linear:1-1\/0\.12 .* 0\.95spherical:0\.95-0\.95\/0$/);
  await expect(lab.locator("[data-scoring-wins]")).toHaveAttribute("data-scoring-wins", /^log20:173\/199\/159 .* quadratic20:155\/186\/155 .* linear500:0\/0\/200 .* spherical500:200\/200\/200$/);
});

test("the Search Lab shows the linear-conflict heuristic on a board you can slide", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-lc-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-lc]");
  await expect(ex).toHaveAttribute("data-lc", "321465780|4|6|12|14|22");
  await ex.getByRole("combobox", { name: /^board/ }).selectOption("087654321");
  await expect(ex).toHaveAttribute("data-lc", "087654321|7|20|28|32|28");
  await expect(ex.getByText("(more than the true distance)")).toBeVisible();
  await ex.getByRole("combobox", { name: /^board/ }).selectOption("132465780");
  await ex.getByRole("button", { name: "tile 8, slide into the blank" }).click();
  await expect(ex).toHaveAttribute("data-lc", /^132465708\|/);
  await ex.getByRole("button", { name: "Run A* with each heuristic" }).click();
  await expect(ex.locator("[data-lc-runs]")).toHaveAttribute("data-lc-runs", /^\d+\|\d+\|\d+\|\d+$/);
  await lab.getByRole("button", { name: "4", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-lc-table]")).toHaveAttribute("data-lc-table", "8:14.2/9.8/9.8/9.8 12:66/17.7/15.5/15.5 16:459.1/123.9/78.2/77.1 20:2646.8/345.4/170.5/168.7 24:12228.2/791.8/398/387.2");
  await expect(lab.locator("[data-lc-stats]")).toHaveAttribute("data-lc-stats", "misplaced:0/0/0.3311/79 manhattan:0/0/0.642/2351 linear:0/0/0.6924/2914 pairwise:7/1800/0.6945/2989");
});

test("the Bayesian Lab learns the machine's HMM with Baum–Welch", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-bw-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-bw]");
  await expect(ex).toHaveAttribute("data-bw", "200|near|79|79|-103.025|0.968|0.489");
  await ex.getByRole("combobox", { name: /^starting guess/ }).selectOption("identical");
  await expect(ex).toHaveAttribute("data-bw", "200|identical|2|2|-109.050|0.500|0.235");
  await ex.getByRole("combobox", { name: /^checks observed/ }).selectOption("1000");
  await ex.getByRole("combobox", { name: /^starting guess/ }).selectOption("swapped");
  await expect(ex).toHaveAttribute("data-bw", "1000|swapped|124|124|-581.850|0.826|0.140");
  await lab.getByRole("button", { name: "The states stay identical for ever", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-bw-table]")).toHaveAttribute("data-bw-table", /^50near:158\/-27\.058 .* 200identical:2\/-109\.05 .* 1000random1:1000\/-612\.529 .* 1000identical:2\/-612\.549$/);
});

test("the Logic Lab solves 2-SAT through the implication graph", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "DPLL on clauses (CNF)" }).click();
  const lab = page.locator("[data-twosat-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-twosat]");
  await expect(ex).toHaveAttribute("data-twosat", "4|4|sat|8|16|0111");
  await ex.getByRole("combobox").selectOption("cycle");
  await expect(ex).toHaveAttribute("data-twosat", "2|4|unsat|1|12|a");
  await expect(ex.getByText("a → b → ¬a shows a cannot be true")).toBeVisible();
  await ex.getByRole("combobox").selectOption("schedule");
  await expect(ex).toHaveAttribute("data-twosat", "4|6|sat|4|20|1101");
  await ex.getByRole("textbox", { name: "2-CNF formula, one clause per line" }).fill("a ∨ b\n¬a");
  await expect(ex).toHaveAttribute("data-twosat", "2|2|sat|4|7|01");
  await ex.getByRole("textbox", { name: "2-CNF formula, one clause per line" }).fill("a ∨ b ∨ c");
  await expect(lab.locator("[data-twosat]")).toHaveAttribute("data-twosat", "error");
  await lab.getByRole("button", { name: "a must be false in every model", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-twosat-table]")).toHaveAttribute("data-twosat-table", "0.5:50/600/52 0.8:50/720/54 1:48/800/54 1.2:35/880/48 1.5:3/1000/18 2:0/1200/2");
});

test("the CSP Lab runs AC-4 with support counters and compares it with AC-3", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-ac4-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ac4]");
  await expect(ex).toHaveAttribute("data-ac4", "chain|1/10|9|0|2,3,3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after event", exact: true }).fill("10");
    await expect(ex).toHaveAttribute("data-ac4", "chain|10/10|24|2|1,1,1", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText(/^Done: the queue is empty/)).toBeVisible();
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("australiaWaNt");
  await expect(ex).toHaveAttribute("data-ac4", "australiaWaNt|1/26|1|0|1,1,3,3,3,3,3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after event", exact: true }).fill("26");
    await expect(ex).toHaveAttribute("data-ac4", "australiaWaNt|26/26|42|4|1,1,1,1,1,1,3", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^counters of/ }).selectOption("SA");
  await expect(ex.getByRole("table", { name: "support counters of SA" })).toBeVisible();
  await lab.getByRole("button", { name: "It depends on the order the constraints come in", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ac4-table]")).toHaveAttribute("data-ac4-table", /^chain:23\/24\+2 australiaWaNt:37\/42\+4 .* lt40fwd:145470\/63960\+10621 lt40rev:44200\/54080\+10621 .* d12-t0\.6:3690\.7\/16260\.8\+53\.4$/);
});

test("the CSP Lab runs generalised arc consistency and solves two sudokus without search", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-gac-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-gac]");
  await expect(ex).toHaveAttribute("data-gac", "hall5|1/5|39|3,3,3,4,4");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after revision", exact: true }).fill("5");
    await expect(ex).toHaveAttribute("data-gac", "hall5|5/5|253|3,3,3,1,1", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^problem/ }).selectOption("kakuro");
  await expect(ex).toHaveAttribute("data-gac", "kakuro|1/12|39|3,9,9,9,9,9");
  await expect(ex.getByText("a + b + c = 6, all different").first()).toBeVisible();
  await lab.getByRole("button", { name: "Exactly 81: one value per cell, the solution", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const sudoku = lab.locator("[data-sudoku]");
  await expect(sudoku).toHaveAttribute("data-sudoku", "sudokuA|217|81");
  await sudoku.getByRole("combobox", { name: /^puzzle/ }).selectOption("sudokuB");
  await expect(sudoku).toHaveAttribute("data-sudoku", "sudokuB|248|81");
  await expect(sudoku.getByRole("img", { name: "GAC on the 27 all-different constraints: 81 candidates" })).toBeVisible();
  await expect(lab.locator("[data-gac-table]")).toHaveAttribute("data-gac-table", "hall3:7/5 hall5:17/11 kakuro:24/18 magic:81/81 sudokuA:217/81 sudokuB:248/81");
});

test("the Logic Lab eliminates variables with Davis–Putnam and compares it with DPLL", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "DPLL on clauses (CNF)" }).click();
  const lab = page.locator("[data-dp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-dp]");
  await expect(ex).toHaveAttribute("data-dp", "given|1/4|4|5|sat");
  await ex.getByRole("combobox", { name: /^example/ }).selectOption("unsat");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after elimination", exact: true }).fill("0");
    await ex.getByRole("slider", { name: "after elimination", exact: true }).fill("3");
    await expect(ex).toHaveAttribute("data-dp", "given|3/3|1|7|unsat", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText(/^Unsatisfiable: the empty clause/)).toBeVisible();
  await ex.getByRole("combobox", { name: /^elimination order/ }).selectOption("fewest");
  await ex.getByRole("combobox", { name: /^example/ }).selectOption("pigeon");
  await expect(ex).toHaveAttribute("data-dp", "fewest|1/6|8|11|unsat");
  await ex.getByRole("textbox", { name: "CNF formula, one clause per line" }).fill("a ∨ b\n¬a ∨ b\n¬b ∨ c");
  await expect(ex).toHaveAttribute("data-dp", "fewest|1/3|2|2|sat");
  await lab.getByRole("button", { name: "So large that an elimination would hold more than 20,000 clauses", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-dp-table]")).toHaveAttribute("data-dp-table", "random-2:311.3/30.1/7.3 random-4.26:9287.6/1782.4/10.8 random-6:21991.7/8165.3/10.2 php-4-3:177/55/10 php-5-4:7338/510/70 php-6-5:71765/6885/518 chain-30:29/29/0");
});

test("the Search Lab runs depth-first branch and bound and compares it with A* and IDA*", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-bnb-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-bnb]");
  await expect(ex).toHaveAttribute("data-bnb", "1|natural|h|1/21|inf|8|10|6");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after event", exact: true }).fill("4");
    await ex.getByRole("slider", { name: "after event", exact: true }).fill("5");
    await expect(ex).toHaveAttribute("data-bnb", "1|natural|h|5/21|20|8|10|6", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("Solution 0→1→3→7→15 with cost 20", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: /^children tried/ }).selectOption("cheapest");
  await expect(ex).toHaveAttribute("data-bnb", "1|cheapest|h|1/9|inf|8|4|4");
  await ex.getByRole("checkbox", { name: "heuristic h = remaining depth" }).uncheck();
  await expect(ex).toHaveAttribute("data-bnb", "1|cheapest|0|1/11|inf|8|5|5");
  await lab.getByRole("button", { name: "Within about 1.5 times A*'s count, while holding far fewer nodes", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-bnb-table]")).toHaveAttribute("data-bnb-table", "dfbnb-h0:533.6/31 dfbnb:228.3/31 dfbnb-cheapest:102.4/31 astar:79.2/238.6 ida:216.7/10");
});

test("the Bayesian Universe filters a dynamic Bayesian network exactly and with the factored approximation", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-dbn-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-dbn]");
  await expect(ex).toHaveAttribute("data-dbn", "0.6|0.8|1|3|0.034,0.037,0.427|0.047,0.047,0.490|0.075");
  await expect(async () => {
    await ex.getByRole("slider", { name: "time step", exact: true }).fill("9");
    await ex.getByRole("slider", { name: "time step", exact: true }).fill("10");
    await expect(ex).toHaveAttribute("data-dbn", "0.6|0.8|1|10|0.416,0.415,0.054|0.371,0.394,0.052|0.086", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("Step 10: the true state is Wear = 0, Heat = 0, Fault = 0; the sensors read Noise = 1", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: /^sensor accuracy/ }).selectOption("0.95");
  await expect(ex).toHaveAttribute("data-dbn", "0.6|0.95|1|10|0.006,0.006,0.006|0.006,0.006,0.007|0.000");
  await ex.getByRole("slider", { name: "coupling c", exact: true }).fill("0");
  await expect(ex).toHaveAttribute("data-dbn", "0|0.95|1|10|0.006,0.994,0.011|0.006,0.994,0.011|0.000");
  await lab.getByRole("button", { name: "About the same: old errors fade as new ones arrive", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-dbn-table]")).toHaveAttribute("data-dbn-table", "0:0/0/0 0.3:0.0263/0.0275/0.0272 0.6:0.0337/0.0345/0.0322 0.9:0.0276/0.0292/0.0303");
  await expect(lab.locator("[data-dbn-params]")).toHaveAttribute("data-dbn-params", "6/12 10/56 14/240 22/4032 38/1047552");
});

test("the Reinforcement Learning Lab runs EXP3 against an adversary that beats deterministic bandit learners", async ({ page }) => {
  await page.goto("/reinforcement");
  const lab = page.locator("[data-adv-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-adv]");
  await expect(ex).toHaveAttribute("data-adv", "adversary|1|10|0.507,0.493|9,9,5,-1,3,3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "after round", exact: true }).fill("999");
    await ex.getByRole("slider", { name: "after round", exact: true }).fill("1000");
    await expect(ex).toHaveAttribute("data-adv", "adversary|1|1000|0.497,0.503|999,470,500,-3,6,11", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^reward sequence/ }).selectOption("switching");
  await expect(ex).toHaveAttribute("data-adv", "switching|1|1000|0.955,0.045|205,0,-77,3,29,22");
  await expect(ex.getByText("Round 1000: EXP3 pulled arm 1 with probability 0.955 and got 0.", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "It scores nothing: regret about half the rounds", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-adv-table]")).toHaveAttribute("data-adv-table", "greedy:999 epsilon:467.2 ucb:500 thompson:11.7 exp3:16 exp3-0.1:25.3");
});

test("the Multi-Agent Lab runs the VCG mechanism on bundles and finds no profitable lie", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Auctions", exact: true }).click();
  const lab = page.locator("[data-vcg-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-vcg]");
  await expect(ex).toHaveAttribute("data-vcg", "complements|120|-,A,B|0,40,40|0,60,60");
  await ex.getByRole("button", { name: /^Search every report/ }).click();
  await expect(ex).toHaveAttribute("data-vcg", "complements|120|-,A,B|0,40,40|0,60,60|0/0,0/15,0/15");
  await expect(ex.getByText("bidder 2: VCG best gain 0 (truth is a best report); pay-your-bid best gain 15 by reporting 45/0/0")).toBeVisible();
  await ex.getByRole("spinbutton", { name: "bidder 1, value of AB", exact: true }).fill("130");
  await expect(ex).toHaveAttribute("data-vcg", "custom|130|AB,-,-|120,0,0|130,0,0");
  await expect(ex.getByText("bidder 1 pays 120 − 0 = 120", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: /^example/ }).selectOption("zeroRevenue");
  await expect(ex).toHaveAttribute("data-vcg", "zeroRevenue|200|-,A,B|0,0,0|0,100,100");
  await lab.getByRole("button", { name: "Nothing", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-vcg-table]")).toHaveAttribute("data-vcg-table", "additive:102.7/33/30 complements:126.7/38.7/29 substitutes:92.3/40.8/30");
});

test("the Decision Lab fits prospect theory to the Allais, framing and coin-flip choices", async ({ page }) => {
  await page.goto("/decision");
  const lab = page.locator("[data-pt-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-pt]");
  await expect(ex).toHaveAttribute("data-pt", "0.88|2.25|0.61|011|1.000/1.493,0.195/0.768,105.903/93.551,-438.526/-321.263,-19.878/0.000");
  await expect(async () => {
    await ex.getByRole("slider", { name: "weighting γ", exact: true }).fill("0.31");
    await ex.getByRole("slider", { name: "weighting γ", exact: true }).fill("0.3");
    await expect(ex).toHaveAttribute("data-pt", "0.88|2.25|0.3|111|1.000/0.909,0.139/0.572,105.903/41.400,-438.526/-114.681,-7.617/0.000", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("Allais pattern (1A and 2B): yes.", { exact: false })).toBeVisible();
  await ex.getByRole("button", { name: "expected value", exact: true }).click();
  await expect(ex).toHaveAttribute("data-pt", "1|1|1|000|1.000/1.390,0.110/0.500,200.000/200.000,-400.000/-400.000,25.000/0.000");
  await lab.getByRole("button", { name: "Yes: the bend of the value curve is enough", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-pt-table]")).toHaveAttribute("data-pt-table", "16|67|72|39|54");
});

test("the Multi-Agent Lab solves a pursuit game by Shapley's value iteration", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Stochastic games", exact: true }).click();
  const lab = page.locator("[data-sg-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sg]");
  await expect(ex).toHaveAttribute("data-sg", "open3|26/26|1|0.703|0.431,0.285,0.285|0.431,0.285,0.000,0.000,0.285");
  await expect(async () => {
    await ex.getByRole("slider", { name: "sweep k", exact: true }).fill("2");
    await ex.getByRole("slider", { name: "sweep k", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-sg", "open3|1/26|1|0.333|0.333,0.333,0.333|0.333,0.333,0.000,0.000,0.333", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "sweep k", exact: true }).fill("25");
    await ex.getByRole("slider", { name: "sweep k", exact: true }).fill("26");
    await expect(ex).toHaveAttribute("data-sg", /^open3\|26\/26\|1\|/, { timeout: 1000 });
  }).toPass();
  await ex.getByRole("button", { name: "click places the chaser (C)", exact: true }).click();
  await ex.getByRole("button", { name: /^row 3, column 3/ }).click();
  await expect(ex).toHaveAttribute("data-sg", "open3|26/26|5|2.469|1.000,0.000,0.000|0.000,1.000,0.000");
  await expect(ex.getByText("The runner's best strategy is pure: stay 1.000.", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "Worse: below Shapley's value, and far below its own forecast", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sg-table]")).toHaveAttribute("data-sg-table", "open3:1.974/1.367 open4:3.546/2.54 pillar:8.898/8.774 random-5x2:-0.325/-1.523 random-5x3:-0.193/-2.525 random-10x3:-0.663/-3.08");
});

test("the Multi-Agent Lab trains minimax-Q beside independent Q-learning", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Stochastic games", exact: true }).click();
  const lab = page.locator("[data-mq-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mq]");
  await expect(ex).toHaveAttribute("data-mq", "open3|1000|0");
  await ex.getByRole("button", { name: "Train both learners", exact: true }).click();
  await expect(ex).toHaveAttribute("data-mq", "open3|1000|0|1.661/1.271|6852");
  await expect(ex.getByText("minimax-Q's frozen policy holds 1.661 against a best responder", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "seeded run" }).selectOption("2");
  await expect(ex).toHaveAttribute("data-mq", "open3|1000|2");
  await ex.getByRole("button", { name: "Train both learners", exact: true }).click();
  await expect(ex).toHaveAttribute("data-mq", "open3|1000|2|1.779/1.367|7156");
  await lab.getByRole("button", { name: "Independent Q-learning, this early in training", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mq-table]")).toHaveAttribute("data-mq-table", "open3-1000:1.548/1.347 open3-4000:1.966/1.367 open3-16000:1.974/1.367 open4-1000:1.589/2.228 open4-4000:3.054/2.521 open4-16000:3.458/2.536 pillar-1000:5.184/5.306 pillar-4000:8.694/6.135 pillar-16000:8.889/8.774");
});

test("the Reinforcement Learning Lab steps through LinUCB on a contextual bandit", async ({ page }) => {
  await page.goto("/reinforcement");
  const lab = page.locator("[data-cb-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cb]");
  await expect(ex).toHaveAttribute("data-cb", "linear|31001|1|9|1.732,1.732,1.732|0|1|53.8,192.4,122.0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "LinUCB step t", exact: true }).fill("49");
    await ex.getByRole("slider", { name: "LinUCB step t", exact: true }).fill("50");
    await expect(ex).toHaveAttribute("data-cb", "linear|31001|50|4|0.617,0.729,0.754|2|0|53.8,192.4,122.0", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("Step 50: LinUCB plays arm 3 and receives 0. It is the best arm for this context. Regret so far: 7.35.", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "reward model" }).selectOption("xor");
  await expect(ex).toHaveAttribute("data-cb", "xor|31001|50|4|0.619,0.667,1.128|2|0|181.5,260.3,142.5");
  await lab.getByRole("button", { name: "One UCB per context", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-cb-table]")).toHaveAttribute("data-cb-table", "linear:32.2/949.6/349.7 xor:671.5/1246.9/392");
});

test("the Reinforcement Learning Lab trains REINFORCE on the aliased corridor", async ({ page }) => {
  await page.goto("/reinforcement");
  await page.getByRole("button", { name: "Policy gradient", exact: true }).click();
  const lab = page.locator("[data-pg-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-pg]");
  await expect(ex).toHaveAttribute("data-pg", "baseline|32001|1|69|0.051|0.486,0.579,0.950");
  await expect(async () => {
    await ex.getByRole("slider", { name: "episode", exact: true }).fill("499");
    await ex.getByRole("slider", { name: "episode", exact: true }).fill("500");
    await expect(ex).toHaveAttribute("data-pg", "baseline|32001|500|3|0.714|0.486,0.579,0.950", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("leaving π(right) = 0.714, worth J = -12.59", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "inspect learner" }).selectOption("egreedy");
  await expect(ex).toHaveAttribute("data-pg", "egreedy|32001|500|19|0.950|0.486,0.579,0.950");
  await expect(ex.getByText("With ε = 0.1 the policy can only be 0.05 or 0.95.", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "A little above one half, about 0.59", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-pg-table]")).toHaveAttribute("data-pg-table", "reinforce:-12.26 baseline:-11.82 egreedy:-44.21");
});

test("the Logic Lab steps through SLD resolution and loses a left-recursive query", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "Variables: unification and chaining", exact: true }).click();
  const lab = page.locator("[data-sld-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sld]");
  await expect(ex).toHaveAttribute("data-sld", "linear|ancestor(ann, W)|1/95|done|5|try");
  await expect(async () => {
    await ex.getByRole("slider", { name: "step", exact: true }).fill("2");
    await ex.getByRole("slider", { name: "step", exact: true }).fill("3");
    await expect(ex).toHaveAttribute("data-sld", "linear|ancestor(ann, W)|3/95|done|5|answer", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("goal list empty: answer ancestor(ann, bob), substitution {W/bob}", { exact: false })).toBeVisible();
  await expect(ex.getByText("gives 5 answers: {W/bob}, {W/cal}, {W/fay}, {W/dee}, {W/eve}", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "recursive rule" }).selectOption("doubling");
  await ex.getByRole("combobox", { name: "query" }).selectOption("ancestor(eve, ann)");
  await expect(ex).toHaveAttribute("data-sld", "doubling|ancestor(eve, ann)|1/400|cut|0|try");
  await lab.getByRole("button", { name: "Never finishes", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sld-table]")).toHaveAttribute("data-sld-table", "l4:33/17/32/8 l8:259/83/128/16 l16:2055/359/512/32 l32:16399/1487/2048/64 d4:53/19/x/x d8:861/89/x/x d16:14725/373/x/x d32:247349/1517/x/x");
});

test("the Logic Lab fills answer tables and refutes a left-recursive query", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "Variables: unification and chaining", exact: true }).click();
  const lab = page.locator("[data-tab-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-tab]");
  await expect(ex).toHaveAttribute("data-tab", "doubling|ancestor(ann, W)|1/2|12|5|129|17");
  await expect(async () => {
    await ex.getByRole("slider", { name: "pass", exact: true }).fill("1");
    await ex.getByRole("slider", { name: "pass", exact: true }).fill("2");
    await expect(ex).toHaveAttribute("data-tab", "doubling|ancestor(ann, W)|2/2|12|5|129|0", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("Nothing new, so the tables are complete: 5 answers to the query, 12 tables, 129 attempts in all.", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "recursive rule" }).selectOption("linear");
  await ex.getByRole("combobox", { name: "tabled query" }).selectOption("ancestor(eve, ann)");
  await expect(ex).toHaveAttribute("data-tab", "linear|ancestor(eve, ann)|1/1|3|0|12|0");
  await lab.getByRole("button", { name: "Answers no, with less work than forward chaining", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-tab-table]")).toHaveAttribute("data-tab-table", "l4:76/58/8 l8:284/214/16 l16:1084/814/32 l32:4220/3166/64 d4:122/62/10 d8:514/270/18 d16:2370/1374/34 d32:12162/8126/66");
});

test("the Logic Lab rewrites the program with magic sets and derives only relevant facts", async ({ page }) => {
  await page.goto("/logic");
  await page.getByRole("button", { name: "Variables: unification and chaining", exact: true }).click();
  const lab = page.locator("[data-magic-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-magic]");
  await expect(ex).toHaveAttribute("data-magic", "linear|ancestor(ann, W)|1/8|6|12|5|438");
  await expect(ex.getByText("magic_ancestor_bf(Y) :- magic_ancestor_bf(X), parent(X, Y). % magic rule", { exact: false })).toBeVisible();
  await expect(async () => {
    await ex.getByRole("slider", { name: "round", exact: true }).fill("7");
    await ex.getByRole("slider", { name: "round", exact: true }).fill("8");
    await expect(ex).toHaveAttribute("data-magic", "linear|ancestor(ann, W)|8/8|6|12|5|438", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: "recursive rule" }).selectOption("doubling");
  await ex.getByRole("combobox", { name: "query to rewrite for" }).selectOption("ancestor(A, eve)");
  await expect(ex).toHaveAttribute("data-magic", "doubling|ancestor(A, eve)|1/7|12|26|4|792");
  await expect(ex.getByText("a magic fact asks for everything", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "Roughly a quarter of them", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-magic-table]")).toHaveAttribute("data-magic-table", "l4:9/2/0/32 l8:35/9/0/268 l16:135/35/0/2024 l32:527/135/0/15376 d4:9/2/1/26 d8:35/9/1/200 d16:135/35/1/2272 d32:527/135/1/33024");
});

test("the Reinforcement Lab runs actor-critic and shows an aliased critic going wrong", async ({ page }) => {
  await page.goto("/reinforcement");
  await page.getByRole("button", { name: "Policy gradient", exact: true }).click();
  const lab = page.locator("[data-ac-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ac]");
  await expect(ex).toHaveAttribute("data-ac", "cells|33001|1|94|0.051|0.574,0.999");
  await expect(async () => {
    await ex.getByRole("slider", { name: "episode", exact: true }).fill("499");
    await ex.getByRole("slider", { name: "episode", exact: true }).fill("500");
    await expect(ex).toHaveAttribute("data-ac", "cells|33001|500|19|0.574|0.574,0.999", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: "inspect critic" }).selectOption("aliased");
  await expect(ex).toHaveAttribute("data-ac", "aliased|33001|500|1985|0.999|0.574,0.999");
  await expect(ex.getByText("so right keeps being reinforced", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "It drifts towards always moving right and gets stuck", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ac-table]")).toHaveAttribute("data-ac-table", "reinforce:-43.82/-19.55/-12.26 baseline:-13.85/-11.79/-11.82 cells:-11.69/-11.67/-11.67 aliased:-22.65/-2130.79/-152122.95");
});

test("the Bayesian Universe runs PageRank power iteration and shows when it never settles", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-pr-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-pr]");
  await expect(ex).toHaveAttribute("data-pr", "ABCDEF|0.85|spread|0/30|30|0.4250|0.3504,0.1739,0.3597,0.0447,0.0463,0.0250");
  await expect(async () => {
    await ex.getByRole("slider", { name: "iteration", exact: true }).fill("29");
    await ex.getByRole("slider", { name: "iteration", exact: true }).fill("30");
    await expect(ex).toHaveAttribute("data-pr", "ABCDEF|0.85|spread|30/30|30|0.4250|0.3504,0.1739,0.3597,0.0447,0.0463,0.0250", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("The direct solve of the linear system gives the same stationary distribution.", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "link graph" }).selectOption("traps");
  await expect(ex).toHaveAttribute("data-pr", "ABCDE|0.85|spread|0/91|91|0.8500|0.2459,0.2391,0.2459,0.2391,0.0300");
  await expect(async () => {
    await ex.getByRole("slider", { name: "damping d", exact: true }).fill("0.99");
    await ex.getByRole("slider", { name: "damping d", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-pr", "ABCDE|1.00|spread|0/3000|none|1.0000|1.0000,0.0000,0.0000,0.0000,0.0000", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("textbox").fill("A B");
  await expect(ex).toHaveAttribute("data-pr", "error");
  await expect(ex.getByRole("alert")).toBeVisible();
  await lab.getByRole("button", { name: "About 16 times as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-pr-table]")).toHaveAttribute("data-pr-table", "web-spread:15/30/38/42/42 dangling-spread:13/21/24/26/26 dangling-drop:99/82/90/96/98 traps-spread:22/91/284/1445/x cycle-spread:22/91/284/1445/x");
});

test("the Bayesian Universe measures how fast lazy random walks mix", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-mix-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mix]");
  await expect(ex).toHaveAttribute("data-mix", "path|12|0/92|46|49.37|0.9545|0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "step t", exact: true }).fill("45");
    await ex.getByRole("slider", { name: "step t", exact: true }).fill("46");
    await expect(ex).toHaveAttribute("data-mix", "path|12|46/92|46|49.37|0.2492|0", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("first drops to 0.25 or below at step 46", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "graph" }).selectOption("cycle");
  await expect(ex).toHaveAttribute("data-mix", "cycle|12|0/28|14|14.93|0.9167|0");
  await lab.getByRole("button", { name: "About four times as long", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mix-table]")).toHaveAttribute("data-mix-table", "path4:4 path8:19 path16:86 path32:365 cycle4:1 cycle8:6 cycle16:25 cycle32:98 complete4:2 complete8:2 complete16:2 complete32:2");
});

test("the Bayesian Universe draws exact samples by coupling from the past", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-cftp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cftp]");
  await expect(ex).toHaveAttribute("data-cftp", "8|834001|8/8|128|true|1|510");
  await expect(ex.getByText("so every starting state would end at 1: that is the exact draw", { exact: false })).toBeVisible();
  await expect(async () => {
    await ex.getByRole("slider", { name: "attempt", exact: true }).fill("2");
    await ex.getByRole("slider", { name: "attempt", exact: true }).fill("1");
    await expect(ex).toHaveAttribute("data-cftp", "8|834001|1/8|1|false|1|510", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("At time 0 they are at 7 and 0", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: "draw" }).selectOption("1");
  await expect(ex).toHaveAttribute("data-cftp", "8|834002|8/8|128|true|3|510");
  await lab.getByRole("button", { name: "Every time", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-cftp-table]")).toHaveAttribute("data-cftp-table", "direct:0/0 cftp:0/0 coalescence:0.75/0.875 fixedN:0.4815/0.6074 fixedN2:0.0524/0.0536");
});

test("the constraint lab treats simulated annealing as a Markov chain", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-anneal-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-anneal]");
  await expect(ex).toHaveAttribute("data-anneal", "6|0.25|0.4778|4|46656");
  await expect(async () => {
    await ex.getByRole("slider", { name: "temperature T" }).fill("11");
    await ex.getByRole("slider", { name: "temperature T" }).fill("12");
    await expect(ex).toHaveAttribute("data-anneal", "6|0.1|0.9976|4|46656", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^queens n/ }).selectOption("4");
  await expect(ex).toHaveAttribute("data-anneal", "4|0.1|0.9996|2|256");
  await expect(ex.getByText("2 of the 256 boards are solutions", { exact: false })).toBeVisible();
  const run = lab.locator("[data-anneal-run]");
  await expect(run).toHaveAttribute("data-anneal-run", "fast|0.8625|1");
  await run.getByRole("combobox", { name: /^schedule on 6-queens/ }).selectOption("slow");
  await expect(run).toHaveAttribute("data-anneal-run", "slow|0.7171|1");
  await expect(run.getByText("The chain is on a solution with probability 0.7171", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "The fixed temperature of 0.1", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-anneal-table]")).toHaveAttribute("data-anneal-table", "fixed05:0.0557 fixed025:0.4747 fixed01:0.8658 fast:0.8625 slow:0.7171 log:0.8559");
});

test("the Bayesian Universe compares parallel tempering with one Metropolis chain", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-pt-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-pt]");
  await expect(ex).toHaveAttribute("data-pt", "5|2|1|0.2718|1895|0.429");
  await ex.getByRole("combobox", { name: /^chains K/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-pt", "5|1|1|1.0000|0|");
  await expect(ex.getByText("It never leaves the mode it started in", { exact: false })).toBeVisible();
  await ex.getByRole("combobox", { name: /^chains K/ }).selectOption("4");
  await expect(ex).toHaveAttribute("data-pt", "5|4|1|0.2684|476|0.761/0.789/0.809");
  await lab.getByRole("button", { name: "2 chains", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-pt-table]")).toHaveAttribute("data-pt-table", "3-1:0.0452 3-2:0.0128 3-4:0.0227 3-8:0.0449 5-1:0.6498 5-2:0.0225 5-4:0.0385 5-8:0.0688");
});

test("the Bayesian Universe cleans a noisy image with a Markov network", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-mrf-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mrf]");
  await expect(ex).toHaveAttribute("data-mrf", "0.5|1|1|3|3|3|3|21.287");
  await expect(async () => {
    await ex.getByRole("slider", { name: "coupling J" }).fill("1");
    await ex.getByRole("slider", { name: "coupling J" }).fill("0");
    await expect(ex).toHaveAttribute("data-mrf", "0|1|1|1|1|1|1|14.661", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("With J = 0 the pixels are independent, so every method returns the observation.", { exact: false })).toBeVisible();
  await expect(async () => {
    await ex.getByRole("slider", { name: "coupling J" }).fill("1");
    await ex.getByRole("slider", { name: "coupling J" }).fill("2");
    await expect(ex).toHaveAttribute("data-mrf", "0.5|1|1|3|3|3|3|21.287", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^noisy image/ }).selectOption("2");
  await expect(ex).toHaveAttribute("data-mrf", "0.5|3|3|1|1|1|1|18.940");
  await lab.getByRole("button", { name: "Each pixel's more likely value", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mrf-table]")).toHaveAttribute("data-mrf-table", "0:3.07/3.07 0.25:2.965/2.535 0.5:2.315/2.535 0.75:2.75/3.14 1:2.965/3.21 1.5:3.005/3.25 2:3.005/3.25");
});

test("the Bayesian Universe compares mean field and loopy BP with the exact marginals", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-mf-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mf]");
  await expect(ex).toHaveAttribute("data-mf", "0.5|2|44|0.1863|0.0375|15.062|16.191|22|44");
  await expect(async () => {
    await ex.getByRole("slider", { name: "sweeps" }).fill("1");
    await ex.getByRole("slider", { name: "sweeps" }).fill("0");
    await expect(ex).toHaveAttribute("data-mf", "0.5|2|0|0.1521|0.1521|12.501|16.191|22|44", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("slider", { name: "coupling J (approximations)" }).fill("6");
  await ex.getByRole("combobox", { name: /^image to clean/ }).selectOption("10");
  await expect(ex).toHaveAttribute("data-mf", "2|11|11|0.4996|0.0002|36.286|52.161|10|11");
  await expect(ex.getByText("Mean field is stuck in the wrong mode here", { exact: false })).toBeVisible();
  await ex.getByRole("slider", { name: "coupling J (approximations)" }).fill("5");
  await ex.getByRole("combobox", { name: /^image to clean/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-mf", "1.5|2|200|0.4931|0.4981|36.032|36.720|6|none");
  await expect(ex.getByText("Loopy BP never settles on this image", { exact: false })).toBeVisible();
  await lab.getByRole("button", { name: "Loopy belief propagation", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mf-table]")).toHaveAttribute("data-mf-table", "0:0/0/0.0229/1 0.25:0.0171/0.0006/0.0231/1 0.5:0.0534/0.0073/0.025/1 0.75:0.064/0.0251/0.0315/1 1:0.0561/0.0405/0.0607/0.99 1.5:0.0622/0.0523/0.0908/0.93 2:0.0782/0.0519/0.0606/0.935");
});

test("the Bayesian Universe learns a Markov network's coupling by likelihood and pseudo-likelihood", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-learn-mrf-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-learn-mrf]");
  await expect(ex).toHaveAttribute("data-learn-mrf", "0.5|20|1|15.500|0.5164|0.5437");
  await ex.getByRole("combobox", { name: /^true J/ }).selectOption("2");
  await ex.getByRole("combobox", { name: /^training images/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-learn-mrf", "0.75|5|1|21.600|0.7615|0.8305");
  await expect(async () => {
    await ex.getByRole("slider", { name: "training set" }).fill("18");
    await ex.getByRole("slider", { name: "training set" }).fill("19");
    await expect(ex).toHaveAttribute("data-learn-mrf", "0.75|5|20|22.400|0.8323|3.0000", { timeout: 1000 });
  }).toPass();
  await expect(ex.getByText("Pseudo-likelihood runs off to the cap", { exact: false })).toBeVisible();
  await ex.getByRole("slider", { name: "training set" }).fill("9");
  await expect(ex).toHaveAttribute("data-learn-mrf", "0.75|5|10|24.000|3.0000|3.0000");
  await lab.getByRole("button", { name: "Both centre on the true J; pseudo-likelihood spreads more", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-learn-mrf-table]")).toHaveAttribute("data-learn-mrf-table", "0.25/5:0.0818/0.0955/0/0 0.25/20:0.0422/0.047/0/0 0.25/100:0.0177/0.0205/0/0 0.25/500:0.0083/0.0093/0/0 0.5/5:0.0724/0.1096/0/0 0.5/20:0.0354/0.0518/0/0 0.5/100:0.0157/0.0219/0/0 0.5/500:0.0079/0.0098/0/0 0.75/5:0.7393/0.7999/24/29 0.75/20:0.0698/0.0978/0/0 0.75/100:0.0251/0.0329/0/0 0.75/500:0.0117/0.0156/0/0");
});

test("the Bayesian Universe trains a conditional random field against joint models", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-crf-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-crf]");
  await expect(ex).toHaveAttribute("data-crf", "asymmetric|20|1|12|0.583,0.809,0.301|0.570,0.627,0.000|0.570,0.808,0.307|2,7,2");
  await ex.getByRole("combobox", { name: /^noise/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-crf", "symmetric|20|1|12|0.533,0.762,0.086|0.528,0.703,0.000|0.528,0.708,0.031|0,0,0");
  await ex.getByRole("combobox", { name: /^training pairs/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-crf", "symmetric|5|1|12|0.536,0.666,-0.153|0.543,0.655,0.000|0.543,0.718,-0.096|0,0,0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "CRF training set" }).fill("3");
    await ex.getByRole("slider", { name: "CRF training set" }).fill("4");
    await expect(ex).toHaveAttribute("data-crf", "symmetric|5|5|12|0.606,0.770,-0.051|0.607,0.693,0.000|0.607,0.637,-0.082|0,0,0", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "The CRF", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-crf-table]")).toHaveAttribute("data-crf-table", "symmetric/5:2.7523/2.5707/2.667 symmetric/20:2.5353/2.503/2.5087 symmetric/100:2.4957/2.4967/2.4927 asymmetric/5:2.2493/3.5967/3.0753 asymmetric/20:2.121/3.5793/2.1033 asymmetric/100:2.0583/3.577/2.0553");
});

test("the Bayesian Universe trains the pixel-grid CRF with the structured perceptron", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-sp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sp]");
  await expect(ex).toHaveAttribute("data-sp", "symmetric|20|7|10|5|14,2,10|9.010,20.100,2.500|16,3,0|8.43|2.69");
  await ex.getByRole("combobox", { name: /^pairs to learn from/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-sp", "symmetric|5|7|10|5|14,12,8|11.360,19.920,3.360|16,3,0|8.01|2.76");
  await ex.getByRole("combobox", { name: /^noise type/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-sp", "asymmetric|5|7|10|5|-2,36,24|9.840,35.160,21.240|1,2,2|3.35|2.29");
  await expect(async () => {
    await ex.getByRole("slider", { name: "perceptron training set" }).fill("1");
    await ex.getByRole("slider", { name: "perceptron training set" }).fill("2");
    await expect(ex).toHaveAttribute("data-sp", "asymmetric|5|3|10|5|22,24,0|10.360,24.280,6.600|1,2,1|4.2|2.82", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Worse than not cleaning at all, on average", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sp-table]")).toHaveAttribute("data-sp-table", "symmetric/5:4.2267/2.821/3.0007 symmetric/20:4.3267/2.656/2.631 symmetric/100:4.0537/2.6587/2.499 asymmetric/5:4.3403/2.786/2.427 asymmetric/20:3.3613/2.637/2.3057 asymmetric/100:4.1083/2.6337/2.299");
});

test("the Bayesian Universe learns the grid's coupling by contrastive divergence", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-cd-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cd]");
  await expect(ex).toHaveAttribute("data-cd", "blocks|20|1|200|16.000|0.5309|2.0040,0.5380,0.5920,0.5309|1.8727,0.5316,0.5429,0.5309|24,24,24,24");
  await ex.getByRole("combobox", { name: /^images to learn from/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-cd", "grid|20|1|200|15.500|0.5164|0.5320,0.5160,0.4560,0.5164|0.5111,0.5091,0.5210,0.5164|14,4,10,14");
  await ex.getByRole("combobox", { name: /^how many images/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-cd", "grid|100|1|200|14.980|0.5017|0.4944,0.4904,0.5168,0.5017|0.4896,0.5015,0.5050,0.5017|8,4,16,10");
  await expect(async () => {
    await ex.getByRole("slider", { name: "CD training set" }).fill("1");
    await ex.getByRole("slider", { name: "CD training set" }).fill("2");
    await expect(ex).toHaveAttribute("data-cd", "grid|100|3|200|15.080|0.5045|0.4980,0.5072,0.4964,0.5045|0.5099,0.5065,0.5012,0.5045|4,14,14,16", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "A much larger J", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-cd-table]")).toHaveAttribute("data-cd-table", "grid/20:0.5017/0.5092/0.503/0.505 grid/100:0.5004/0.4996/0.5011/0.5013 blocks/20:0.5309/1.8767/0.5348/0.5332 blocks/100:0.5309/1.8803/0.5336/0.5313 noisyBlocks/20:0.3675/0.457/0.3677/0.372 noisyBlocks/100:0.3657/0.447/0.3654/0.3665");
});

test("the Bayesian Universe learns the grid's coupling by ratio matching", async ({ page }) => {
  await page.goto("/bayesian");
  const lab = page.locator("[data-rm-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-rm]");
  await expect(ex).toHaveAttribute("data-rm", "grid|20|1|15.500|0.5164|0.5437|0.4951|0,4,6,19,39,34,70,103,45");
  await ex.getByRole("combobox", { name: /^images to fit/ }).selectOption("2");
  await expect(ex).toHaveAttribute("data-rm", "noisyBlocks|20|1|10.400|0.3741|0.4593|0.5092|1,6,14,22,34,70,106,62,5");
  await ex.getByRole("combobox", { name: /^number of images/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-rm", "noisyBlocks|100|1|10.580|0.3793|0.4838|0.5510|0,34,71,100,142,382,561,284,26");
  await expect(async () => {
    await ex.getByRole("slider", { name: "ratio-matching training set" }).fill("1");
    await ex.getByRole("slider", { name: "ratio-matching training set" }).fill("2");
    await expect(ex).toHaveAttribute("data-rm", "noisyBlocks|100|3|9.800|0.3566|0.4217|0.4642|5,35,82,121,160,357,530,287,23", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^images to fit/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-rm", "blocks|100|3|16.000|0.5309|3.0000|3.0000|0,0,0,0,0,400,800,400,0");
  await lab.getByRole("button", { name: "Next to CD-1", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-rm-table]")).toHaveAttribute("data-rm-table", "grid/20:0.5017/0.5132/0.5078/0,0 grid/100:0.5004/0.5016/0.5093/0,0 blocks/20:0.5309/3/3/30,30 blocks/100:0.5309/3/3/30,30 noisyBlocks/20:0.3675/0.4581/0.5228/0,0 noisyBlocks/100:0.3657/0.4476/0.51/0,0");
});

test("the Search lab compares jump point search with A* on grid maps", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-jps-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-jps]");
  await expect(ex).toHaveAttribute("data-jps", "0.2|1|51.4558|313,526,4307|141,218,7028,1253|141");
  await ex.getByRole("combobox", { name: /^obstacle density/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-jps", "0|1|43.8406|32,154,490|2,2,6952,1023|2");
  await ex.getByRole("combobox", { name: /^obstacle density/ }).selectOption("3");
  await expect(ex).toHaveAttribute("data-jps", "0.3|1|none|57,58,648|24,25,390,69|24");
  await expect(async () => {
    await ex.getByRole("slider", { name: "grid map" }).fill("1");
    await ex.getByRole("slider", { name: "grid map" }).fill("2");
    await expect(ex).toHaveAttribute("data-jps", "0.3|3|54.3848|203,302,2611|98,139,2766,513|98", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "jump point expansions shown" }).fill("9");
    await ex.getByRole("slider", { name: "jump point expansions shown" }).fill("10");
    await expect(ex).toHaveAttribute("data-jps", "0.3|3|54.3848|203,302,2611|98,139,2766,513|10", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Far more often", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-jps-table]")).toHaveAttribute("data-jps-table", "0:100/32/2/490/6952/0 0.1:98/180.3265/86.8878/2628.2959/7091.7857/0 0.2:82/295.8293/144.2317/4025.2927/6225.0244/0 0.3:59/338/158.8644/4306.0678/4731.8475/0");
});

test("the Search lab runs ARA* pass by pass against restarted weighted A*", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-ara-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ara]");
  await expect(ex).toHaveAttribute("data-ara", "0.2|5|51.4558|ara 54,0,0,119,214|restarted 54,60,109,144,359|359|5");
  await expect(async () => {
    await ex.getByRole("slider", { name: "ARA* pass shown" }).fill("3");
    await ex.getByRole("slider", { name: "ARA* pass shown" }).fill("2");
    await expect(ex).toHaveAttribute("data-ara", "0.2|5|51.4558|ara 54,0,0,119,214|restarted 54,60,109,144,359|359|2", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^obstacles on the map/ }).selectOption("3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for ARA*" }).fill("2");
    await ex.getByRole("slider", { name: "map for ARA*" }).fill("1");
    await expect(ex).toHaveAttribute("data-ara", "0.3|2|57.7990|ara 138,9,209,50,71|restarted 138,184,221,280,340|340|5", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^obstacles on the map/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-ara", /^0\|2\|/);
  await lab.getByRole("button", { name: "A little more than A*", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ara-table]")).toHaveAttribute("data-ara-table", "0:100/31/31/31/100/100/0/0 0.1:98/179.3265/188.602/399.0612/98/4/0/0 0.2:82/294.8293/336.5244/698.0366/82/0/0/0 0.3:59/337/403.9322/1016.2542/42/0/0/0");
});

test("the Search lab repairs a search with LPA* after the map changes", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-lpa-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-lpa]");
  await expect(ex).toHaveAttribute("data-lpa", "0|5|659|51.4558>52.0416|406,360|134,66,381|134");
  await expect(async () => {
    await ex.getByRole("slider", { name: "repair pops shown" }).fill("11");
    await ex.getByRole("slider", { name: "repair pops shown" }).fill("10");
    await expect(ex).toHaveAttribute("data-lpa", "0|5|659|51.4558>52.0416|406,360|134,66,381|10", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^change to the map/ }).selectOption("3");
  await expect(ex).toHaveAttribute("data-lpa", "3|5|36,65,68,96,99,129,135,166,199,225|51.4558>52.0416|406,360|458,235,357|458");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for LPA*" }).fill("2");
    await ex.getByRole("slider", { name: "map for LPA*" }).fill("1");
    await expect(ex).toHaveAttribute("data-lpa", "3|2|5,36,37,66,71,97,130,132,135,197|50.2843>51.4558|358,324|636,338,282|636", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Far more than starting over", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-lpa-table]")).toHaveAttribute("data-lpa-table", "path1:82/77/179.622/323.9878/61/0 path5:82/54/432.9756/358.6951/34/0 start1:82/81/100.9512/291.0976/70/0 start10:82/64/421.4756/228.561/13/0 anywhere1:82/82/20.8902/296.9024/79/0 anywhere10:82/78/138.0244/309.7805/71/0 goal1:82/80/29.8415/321.2439/82/0 goal10:82/67/159.561/432.8659/82/0");
});

test("the Search lab walks a D* Lite robot beside a replanning A* robot", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-dstar-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-dstar]");
  await expect(ex).toHaveAttribute("data-dstar", "1|5|57.7990,33,348|57.7990,25,925|52");
  await expect(async () => {
    await ex.getByRole("slider", { name: "robot steps shown" }).fill("11");
    await ex.getByRole("slider", { name: "robot steps shown" }).fill("10");
    await expect(ex).toHaveAttribute("data-dstar", "1|5|57.7990,33,348|57.7990,25,925|10", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^sensing radius/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-dstar", "3|5|53.7990,38,463|53.7990,18,819|48");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for the robots" }).fill("2");
    await ex.getByRole("slider", { name: "map for the robots" }).fill("1");
    await expect(ex).toHaveAttribute("data-dstar", "3|2|53.4558,34,399|53.4558,14,626|46", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Fewer, although it replans more often", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-dstar-table]")).toHaveAttribute("data-dstar-table", "0.1r1:98/344.3571/212.3469/50.5487/49.5115/0 0.1r3:98/353.8571/254.1224/48.5797/48.2493/0 0.2r1:82/725/406.561/62.9394/61.3805/0 0.2r3:82/680.4756/440.5366/54.1446/53.7569/0 0.3r1:59/1400.5424/718.0678/90.3805/91.4236/0 0.3r3:59/1128.8644/735.4915/69.2594/69.1095/0");
});

test("the Search lab runs bidirectional A* beside A*", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-bi-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-bi]");
  await expect(ex).toHaveAttribute("data-bi", "0.2|5|51.4558|360,212,288|212,54.3848|804,564|500");
  await expect(async () => {
    await ex.getByRole("slider", { name: "bidirectional expansions shown" }).fill("201");
    await ex.getByRole("slider", { name: "bidirectional expansions shown" }).fill("200");
    await expect(ex).toHaveAttribute("data-bi", "0.2|5|51.4558|360,212,288|212,54.3848|804,564|200", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for both directions" }).fill("5");
    await ex.getByRole("slider", { name: "map for both directions" }).fill("6");
    await expect(ex).toHaveAttribute("data-bi", "0.2|7|∞|810,5,8|-1,∞|810,14|13", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^obstacles on this map/ }).selectOption("3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for both directions" }).fill("2");
    await ex.getByRole("slider", { name: "map for both directions" }).fill("1");
    await expect(ex).toHaveAttribute("data-bi", "0.3|2|57.7990|341,338,253|152,57.7990|680,417|591", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "More than A*", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-bi-table]")).toHaveAttribute("data-bi-table", "0:100/32/31/1024/691/0 0.1:98/180.3265/262.8061/922.398/677.2653/0 0.2:82/295.8293/481.1341/814/595.8415/0 0.3:59/338/561.5085/690.3051/456.1695/0");
});

test("the Search lab compares landmark heuristics with the octile distance", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-alt-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-alt]");
  await expect(ex).toHaveAttribute("data-alt", "0.2|2|6|farthest|4|17.2426|77,22|14.4142,17.2426|3180");
  await expect(async () => {
    await ex.getByRole("slider", { name: "query on this map" }).fill("4");
    await ex.getByRole("slider", { name: "query on this map" }).fill("6");
    await expect(ex).toHaveAttribute("data-alt", "0.2|2|7|farthest|4|30.0711|142,84|25.4853,28.6569|3180", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("slider", { name: "query on this map" }).fill("5");
  await ex.getByRole("combobox", { name: /^landmark placement/ }).selectOption("random");
  await expect(ex).toHaveAttribute("data-alt", "0.2|2|6|random|4|17.2426|77,37|14.4142,14.4142|3180");
  await ex.getByRole("combobox", { name: /^landmark placement/ }).selectOption("farthest");
  await ex.getByRole("combobox", { name: /^landmarks/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-alt", "0.2|2|6|farthest|1|17.2426|77,77|14.4142,14.4142|795");
  await ex.getByRole("combobox", { name: /^obstacles on the landmark map/ }).selectOption("0");
  await ex.getByRole("combobox", { name: /^landmarks/ }).selectOption("4");
  await expect(ex).toHaveAttribute("data-alt", "0|2|6|farthest|4|26.7990|104,104|26.7990,26.7990|4096");
  await lab.getByRole("button", { name: "About half", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-alt-table]");
  await expect(table).toHaveAttribute("data-alt-table", "0.2:70.0133/0 63.2967/122 57.61/132 48.7933/154 40.7583/223 61.1733/93 55.1367/110 42.575/119 35.3317/188");
  await table.getByRole("combobox", { name: /^obstacles in the table/ }).selectOption("3");
  await expect(table).toHaveAttribute("data-alt-table", "0.3:100.4717/0 81.95/38 69.59/46 57.6583/66 44.3283/100 74.9983/28 60.5133/35 44.1667/50 35.9283/87");
});

test("the Search lab runs fringe search pass by pass", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-fringe-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-fringe]");
  await expect(ex).toHaveAttribute("data-fringe", "0.2|5|51.4558|360,5990|393,1519,25|17196,35|25:51.4558:393:59");
  await expect(async () => {
    await ex.getByRole("slider", { name: "fringe pass shown" }).fill("10");
    await ex.getByRole("slider", { name: "fringe pass shown" }).fill("9");
    await expect(ex).toHaveAttribute("data-fringe", "0.2|5|51.4558|360,5990|393,1519,25|17196,35|10:48.1838:78:24", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for fringe search" }).fill("5");
    await ex.getByRole("slider", { name: "map for fringe search" }).fill("6");
    await expect(ex).toHaveAttribute("data-fringe", "0.2|7|∞|810,12944|810,5282,156|capped,89|156:72.7279:810:0", { timeout: 3000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^obstacles on the fringe map/ }).selectOption("3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for fringe search" }).fill("2");
    await ex.getByRole("slider", { name: "map for fringe search" }).fill("1");
    await expect(ex).toHaveAttribute("data-fringe", "0.3|2|57.7990|341,4275|343,2036,64|70267,77|64:57.7990:343:36", { timeout: 3000 });
  }).toPass();
  await lab.getByRole("button", { name: "About as many as A*, slightly more", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-fringe-table]")).toHaveAttribute("data-fringe-table", "0:32/32/0/154/32/0 0.1:180.3265/207.3571/0/606.8776/2090.1939/0 0.2:295.8293/316.9024/0/1155.1341/16419.7561/0 0.3:338/346.1695/0/1720.2373/97165.678/0");
});

test("the Search lab compares any-angle paths", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-any-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-any]");
  await expect(ex).toHaveAttribute("data-any", "0.2|5|51.4558,47.8940,49.0872,46.4539|11,14,14|188,1110,95171");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for any-angle paths" }).fill("5");
    await ex.getByRole("slider", { name: "map for any-angle paths" }).fill("6");
    await expect(ex).toHaveAttribute("data-any", "0.2|7|∞,∞,∞,∞|0,0,0|0,2086,172145", { timeout: 3000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^obstacles on the any-angle map/ }).selectOption("3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for any-angle paths" }).fill("2");
    await ex.getByRole("slider", { name: "map for any-angle paths" }).fill("1");
    await expect(ex).toHaveAttribute("data-any", "0.3|2|57.7990,53.4556,55.2111,51.9308|15,20,16|313,741,134048", { timeout: 3000 });
  }).toPass();
  await lab.getByRole("button", { name: "Smoothed A* on most maps", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-any-table]")).toHaveAttribute("data-any-table", "0:43.8406/43.8406/43.8406/43.8406/0-0 0.1:47.3553/45.3959/45.3379/44.6535/52-39 0.2:50.976/48.155/48.5287/46.7867/22-58 0.3:56.5467/53.2596/54.3775/51.7894/6-52");
});

test("the Search lab plans hierarchically with HPA*", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-hpa-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-hpa]");
  await expect(ex).toHaveAttribute("data-hpa", "0.2|2|7|46,101,334,4820|30.0711,142|33.8284,10,31,85");
  await expect(async () => {
    await ex.getByRole("slider", { name: "query across clusters" }).fill("2");
    await ex.getByRole("slider", { name: "query across clusters" }).fill("3");
    await expect(ex).toHaveAttribute("data-hpa", "0.2|2|4|46,101,334,4820|21.6569,51|22.8284,8,16,97", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "query across clusters" }).fill("5");
    await ex.getByRole("slider", { name: "query across clusters" }).fill("6");
    await ex.getByRole("slider", { name: "map for clusters" }).fill("3");
    await ex.getByRole("slider", { name: "map for clusters" }).fill("4");
    await expect(ex).toHaveAttribute("data-hpa", "0.2|5|7|58,114,376,5191|31.1421,177|31.1421,8,29,95", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "map for clusters" }).fill("0");
    await ex.getByRole("slider", { name: "map for clusters" }).fill("1");
    await ex.getByRole("combobox", { name: /^obstacles on the clustered map/ }).selectOption("0");
    await expect(ex).toHaveAttribute("data-hpa", "0|2|7|24,60,132,3840|13.8995,17|15.6569,5,7,128", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "More than A*", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-hpa-table]")).toHaveAttribute("data-hpa-table", "0:34.7767/7.6483/128/1.0931/91/0 0.1:42.5483/11.5933/115.2017/1.0791/125/0 0.2:70.0133/16.88/98.2433/1.0609/128/0 0.3:100.4717/21.265/77.7117/1.0489/183/0");
});

test("the Search lab plans several agents without collisions", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-mapf-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mapf]");
  await expect(ex).toHaveAttribute("data-mapf", "0.2|6|1|independent|65,11|fail|68,110|1:1");
  await expect(async () => {
    await ex.getByRole("slider", { name: "time step shown" }).fill("2");
    await ex.getByRole("slider", { name: "time step shown" }).fill("3");
    await expect(ex).toHaveAttribute("data-mapf", "0.2|6|1|independent|65,11|fail|68,110|3:2", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^planning method/ }).selectOption("cbs");
  await expect(ex).toHaveAttribute("data-mapf", "0.2|6|1|cbs|65,11|fail|68,110|15:0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "agent instance" }).fill("1");
    await ex.getByRole("slider", { name: "agent instance" }).fill("2");
    await ex.getByRole("combobox", { name: /^planning method/ }).selectOption("prioritized");
    await expect(ex).toHaveAttribute("data-mapf", "0.2|6|3|prioritized|40,6|46|41,9|15:0", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "About one in eight", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-mapf-table]");
  await expect(table).toHaveAttribute("data-mapf-table", "0.2:2/50/0/42/0/2 4/50/0/18/3/11 6/47/3/8/6/18 8/40/10/0/7/27");
  await table.getByRole("combobox", { name: /^obstacles in the agent table/ }).selectOption("3");
  await expect(table).toHaveAttribute("data-mapf-table", "0.3:2/50/0/40/2/3 4/50/0/8/6/14 6/41/9/1/9/24 8/16/34/1/7/7");
});

test("the Search lab steps through conflict-based search's constraint tree", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-cbs-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cbs]");
  await expect(ex).toHaveAttribute("data-cbs", "0.2|4|38|first|8,15,28|1:0,26,2,non");
  await expect(async () => {
    await ex.getByRole("slider", { name: "expanded node shown" }).fill("2");
    await ex.getByRole("slider", { name: "expanded node shown" }).fill("3");
    await expect(ex).toHaveAttribute("data-cbs", "0.2|4|38|first|8,15,28|4:4,27,1,cardinal", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^conflict to split on/ }).selectOption("cardinal");
  await expect(ex).toHaveAttribute("data-cbs", "0.2|4|38|cardinal|5,9,28|1:0,26,2,cardinal");
  await expect(async () => {
    await ex.getByRole("slider", { name: "expanded node shown" }).fill("3");
    await ex.getByRole("slider", { name: "expanded node shown" }).fill("4");
    await expect(ex).toHaveAttribute("data-cbs", "0.2|4|38|cardinal|5,9,28|5:7,28,0,-", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "tree instance" }).fill("3");
    await ex.getByRole("slider", { name: "tree instance" }).fill("4");
    await expect(ex).toHaveAttribute("data-cbs", "0.2|4|5|cardinal|3,5,25|1:0,25,2,semi", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "About a sixth", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-cbs-table]");
  await expect(table).toHaveAttribute("data-cbs-table", "0.2:2/50/50/1.2/1.2/0 4/50/50/19.4/9.2/1 6/47/50/99.3/15.4/2 8/40/45/250.3/38.7/1");
  await table.getByRole("combobox", { name: /^obstacles in the tree table/ }).selectOption("3");
  await expect(table).toHaveAttribute("data-cbs-table", "0.3:2/50/50/1.6/1.6/0 4/50/50/82.6/29.2/1 6/41/45/459.9/99.8/1 8/16/27/447.8/151.2/0");
});

test("the Search lab trades optimality for speed with focal lists", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-ecbs-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ecbs]");
  await expect(ex).toHaveAttribute("data-ecbs", "0.2|6|24|1.5|3,54,50|1:0,46,1,1");
  await expect(async () => {
    await ex.getByRole("slider", { name: "focal expansion shown" }).fill("1");
    await ex.getByRole("slider", { name: "focal expansion shown" }).fill("2");
    await expect(ex).toHaveAttribute("data-ecbs", "0.2|6|24|1.5|3,54,50|3:3,47,3,3", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^suboptimality factor w/ }).selectOption("1");
  await expect(ex).toHaveAttribute("data-ecbs", "0.2|6|24|1|31,50,50|1:0,46,1,1");
  await expect(async () => {
    await ex.getByRole("slider", { name: "focal expansion shown" }).fill("4");
    await ex.getByRole("slider", { name: "focal expansion shown" }).fill("5");
    await expect(ex).toHaveAttribute("data-ecbs", "0.2|6|24|1|31,50,50|6:6,48,6,2", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "focal instance" }).fill("15");
    await ex.getByRole("slider", { name: "focal instance" }).fill("16");
    await ex.getByRole("combobox", { name: /^suboptimality factor w/ }).selectOption("2");
    await expect(ex).toHaveAttribute("data-ecbs", "0.2|6|17|2|2,55,49|1:0,41,1,1", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Well inside it: under 10% above", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-ecbs-table]");
  await expect(table).toHaveAttribute("data-ecbs-table", "0.3:1/23/461.5/1.000/1.000 1.1/26/538.0/1.006/1.071 1.5/46/13.6/1.054/1.235 2/50/3.1/1.077/1.404");
  await table.getByRole("combobox", { name: /^obstacles in the focal table/ }).selectOption("1");
  await expect(table).toHaveAttribute("data-ecbs-table", "0.1:1/49/23.7/1.000/1.000 1.1/50/76.1/1.007/1.068 1.5/50/1.8/1.025/1.115 2/50/1.6/1.025/1.123");
});

test("the Search lab plans agents a few steps ahead with windows", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-whca-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-whca]");
  await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|4|timeout,100,50|100:98,5");
  await expect(async () => {
    await ex.getByRole("slider", { name: "windowed time shown" }).fill("4");
    await ex.getByRole("slider", { name: "windowed time shown" }).fill("5");
    await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|4|timeout,100,50|5:4,3", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^window W/ }).selectOption("8");
  await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|8|solved,40,3|12:8,6");
  await expect(async () => {
    await ex.getByRole("slider", { name: "windowed time shown" }).fill("6");
    await ex.getByRole("slider", { name: "windowed time shown" }).fill("7");
    await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|8|solved,40,3|7:4,3", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "windowed instance" }).fill("0");
    await ex.getByRole("slider", { name: "windowed instance" }).fill("1");
    await ex.getByRole("combobox", { name: /^window W/ }).selectOption("2");
    await expect(ex).toHaveAttribute("data-whca", "0.2|6|2|2|boxed-in,6,7|6:6,4", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "More than half", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-whca-table]");
  await expect(table).toHaveAttribute("data-whca-table", "0.1:2/0/3,1,0,0 4/0/1,0,0,0 6/1/13,3,1,1 8/3/27,6,3,3");
  await table.getByRole("combobox", { name: /^obstacles in the window table/ }).selectOption("3");
  await expect(table).toHaveAttribute("data-whca-table", "0.3:2/2/2,2,2,2 4/6/10,7,6,6 6/16/27,22,18,16 8/32/46,41,37,33");
});

test("the Search lab rotates priorities and lets resting agents yield", async ({ page }) => {
  await page.goto("/search");
  const ex = page.locator("[data-whca-lab] [data-whca]");
  await ex.scrollIntoViewIfNeeded();
  await expect(ex).toHaveAttribute("data-whca-opts", "fixed|keep|1,2,3,4,5,6");
  await ex.getByRole("combobox", { name: /^priority order/ }).selectOption("rotate");
  await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|4|solved,43,6|12:10,6");
  await expect(ex).toHaveAttribute("data-whca-opts", "rotate|keep|6,1,2,3,4,5");
  await expect(async () => {
    await ex.getByRole("slider", { name: "windowed time shown" }).fill("5");
    await ex.getByRole("slider", { name: "windowed time shown" }).fill("6");
    await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|4|solved,43,6|6:6,4", { timeout: 1000 });
  }).toPass();
  await expect(ex).toHaveAttribute("data-whca-opts", "rotate|keep|4,5,6,1,2,3");
  await ex.getByRole("combobox", { name: /^agents resting on their goals/ }).selectOption("yield");
  await expect(ex).toHaveAttribute("data-whca", "0.2|6|44|4|solved,39,5|10:8,6");
  await expect(ex).toHaveAttribute("data-whca-opts", "rotate|yield|5,4,6,1,2,3");
  const lab = page.locator("[data-whca-priority-lab]");
  await lab.scrollIntoViewIfNeeded();
  await lab.getByRole("button", { name: "Most timeouts go, but many of those runs now fail by boxing an agent in", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-whca-priority-table]");
  await expect(table).toHaveAttribute("data-whca-priority-table", "0.3|4:2/0+2,0+0,0+0,0+0 4/1+6,2+0,1+0,2+0 6/3+19,9+4,4+4,7+4 8/9+32,24+4,19+6,19+3");
  await table.getByRole("combobox", { name: /^window in the priority table/ }).selectOption("8");
  await expect(table).toHaveAttribute("data-whca-priority-table", "0.3|8:2/0+2,0+0,0+0,0+0 4/1+5,1+0,1+0,1+0 6/3+15,9+2,7+1,6+1 8/5+32,20+4,15+2,16+2");
});

test("the Search lab runs lifelong pathfinding and compares throughput", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-lifelong-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-lifelong]");
  await expect(ex).toHaveAttribute("data-lifelong", "0.3|16|2|4|fixed|202,108|108:202,108,16");
  await expect(async () => {
    await ex.getByRole("slider", { name: "lifelong time shown" }).fill("49");
    await ex.getByRole("slider", { name: "lifelong time shown" }).fill("50");
    await expect(ex).toHaveAttribute("data-lifelong", "0.3|16|2|4|fixed|202,108|50:90,50,2", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^lifelong priority order/ }).selectOption("rotate");
  await expect(ex).toHaveAttribute("data-lifelong", "0.3|16|2|4|rotate|159,94|94:159,94,16");
  await ex.getByRole("combobox", { name: /^agents for lifelong planning/ }).selectOption("20");
  await expect(ex).toHaveAttribute("data-lifelong", "0.3|20|2|4|rotate|79,40|40:79,40,20");
  await ex.getByRole("combobox", { name: /^obstacles for lifelong planning/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-lifelong", "0|20|2|4|rotate|556,-|200:556,198,1");
  await lab.getByRole("button", { name: "It levels off from 12 to 16 and falls at 20, where most runs stop early", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-lifelong-table]");
  await expect(table).toHaveAttribute("data-lifelong-table", "0.3|fixed:1/17.5+0,15.9+0,13.6+0 2/33.8+0,30.6+0,26.2+0 4/52.6+2,54.9+0,46.8+1 8/71.5+4,79.4+3,75.5+2 12/77.6+7,85.3+5,87.7+5 16/70.3+13,85.6+10,88.5+8 20/64.4+14,74.3+13,70.9+13");
  await table.getByRole("combobox", { name: /^priorities in the throughput table/ }).selectOption("rotate");
  await expect(table).toHaveAttribute("data-lifelong-table", "0.3|rotate:1/17.5+0,15.9+0,13.6+0 2/15.3+0,28.7+0,26.4+0 4/50.3+0,53.3+1,48.5+0 8/73.5+9,80.1+5,75.2+2 12/84.3+11,90.9+7,89.8+6 16/66.4+15,84.7+12,86.4+10 20/65.0+14,72.6+13,71.7+12");
  await table.getByRole("combobox", { name: /^obstacles in the throughput table/ }).selectOption("0");
  await expect(table).toHaveAttribute("data-lifelong-table", "0|rotate:1/18.4+0,16.9+0,14.3+0 2/37.1+0,33.9+0,28.7+0 4/71.9+0,66.2+0,56.3+0 8/137.9+0,126.9+0,109.3+0 12/199.7+0,185.8+0,160.4+0 16/256.4+0,239.5+0,209.0+0 20/306.3+0,287.8+0,250.7+0");
});

test("the Search lab passes a token of whole paths and compares it with windowed planning", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-token-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-token]");
  await expect(ex).toHaveAttribute("data-token", "0.3|8|1|18,1474,27|200:18,8");
  await expect(async () => {
    await ex.getByRole("slider", { name: "token passing time shown" }).fill("19");
    await ex.getByRole("slider", { name: "token passing time shown" }).fill("20");
    await expect(ex).toHaveAttribute("data-token", "0.3|8|1|18,1474,27|20:13,3", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^obstacles for token passing/ }).selectOption("0");
  await expect(ex).toHaveAttribute("data-token", "0|8|1|259,114,200|200:259,0");
  await lab.getByRole("button", { name: "Clearly fewer, about two thirds as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-token-table]");
  await expect(table).toHaveAttribute("data-token-table", "0:1/18.4,0,18.4 2/36.6,0,37.1 4/69.5,0,72.1 8/126.8,0,138.4 12/172.1,0,201.0 16/200.6,0,257.8 20/208.1,0,307.1");
  await table.getByRole("combobox", { name: /^obstacles in the token table/ }).selectOption("3");
  await expect(table).toHaveAttribute("data-token-table", "0.3:1/17.5,0,17.5 2/29.1,3,33.8 4/41.8,7,54.9 8/49.5,10,80.1 12/32.8,15,90.9 16/12.0,20,88.5 20/6.4,20,74.3");
});

test("the Search lab gives token passing parking cells and counts stuck runs", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-parking-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-parking]");
  await expect(ex).toHaveAttribute("data-parking", "0.3|8|1|park|17|98,693,200|200:98,4,5");
  await expect(async () => {
    await ex.getByRole("slider", { name: "parking time shown" }).fill("29");
    await ex.getByRole("slider", { name: "parking time shown" }).fill("30");
    await expect(ex).toHaveAttribute("data-parking", "0.3|8|1|park|17|98,693,200|30:17,2,3", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^an agent with no path/ }).selectOption("plain");
  await expect(ex).toHaveAttribute("data-parking", "0.3|8|1|plain|17|11,1511,16|200:11,8,3");
  await ex.getByRole("combobox", { name: /^agents with parking cells/ }).selectOption("20");
  await expect(ex).toHaveAttribute("data-parking", "0.3|20|1|plain|17|15,3900,17|200:15,20,14");
  await ex.getByRole("combobox", { name: /^an agent with no path/ }).selectOption("park");
  await expect(ex).toHaveAttribute("data-parking", "0.3|20|1|park|17|99,2868,197|200:99,17,14");
  await lab.getByRole("button", { name: "Under half, all on maps without a parking cell for every agent", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  const table = lab.locator("[data-parking-table]");
  await expect(table).toHaveAttribute("data-parking-table", "0.3:1/0,0,0,0 2/0,3,0,0 4/0,9,0,0 8/1,13,0,0 12/2,14,2,0 16/8,19,3,0 20/15,20,9,0");
  await table.getByRole("combobox", { name: /^obstacles in the parking table/ }).selectOption("2");
  await expect(table).toHaveAttribute("data-parking-table", "0.2:1/0,0,0,0 2/0,0,0,0 4/0,1,0,0 8/0,5,0,0 12/0,10,0,0 16/0,12,0,0 20/6,19,0,0");
});

test("the constraint lab's breakout method raises weights at local minima", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-breakout-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-breakout]");
  await expect(ex).toHaveAttribute("data-breakout", "colour30|breakout|1|67,23,4|67:0,0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "breakout step shown" }).fill("29");
    await ex.getByRole("slider", { name: "breakout step shown" }).fill("30");
    await expect(ex).toHaveAttribute("data-breakout", "colour30|breakout|1|67,23,4|30:1,1", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^local search method/ }).selectOption("tabu");
  await expect(ex).toHaveAttribute("data-breakout", "colour30|tabu|1|112,0,1|112:0,0");
  await ex.getByRole("combobox", { name: /^local search method/ }).selectOption("hill");
  await expect(ex).toHaveAttribute("data-breakout", "colour30|hill|1|-,0,1|10:5,5");
  await ex.getByRole("combobox", { name: /^breakout problem/ }).selectOption("queens8");
  await expect(ex).toHaveAttribute("data-breakout", "queens8|hill|1|-,0,1|4:2,2");
  await ex.getByRole("combobox", { name: /^local search method/ }).selectOption("breakout");
  await expect(ex).toHaveAttribute("data-breakout", "queens8|breakout|1|42,18,3|42:0,0");
  await lab.getByRole("button", { name: "Breakout", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-breakout-table]")).toHaveAttribute("data-breakout-table", "queens8/4,30,30,30 queens16/1,30,30,30 colour30/2,23,30,30 colour60/0,1,17,30 colour100/0,0,1,25");
});

test("the constraint lab's distributed breakout moves agents that beat their neighbours", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-db-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-db]");
  await expect(ex).toHaveAttribute("data-db", "colour30|1|43|1:20,22,29/0/14");
  await expect(async () => {
    await ex.getByRole("slider", { name: "round shown" }).fill("9");
    await ex.getByRole("slider", { name: "round shown" }).fill("10");
    await expect(ex).toHaveAttribute("data-db", "colour30|1|43|10:18,25/3/4", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^distributed breakout problem/ }).selectOption("colour60");
  await expect(ex).toHaveAttribute("data-db", "colour60|1|241|1:10,11,17,19,39,55,56/2/27");
  await lab.getByRole("button", { name: "About half as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-db-table]")).toHaveAttribute("data-db-table", "queens8/30,15/30,15 queens16/30,23/30,23 colour30/30,22/30,37 colour60/30,96/30,172 colour100/23,192/25,366");
});

test("the constraint lab's asynchronous backtracking proves a graph has no colouring", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-abt-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-abt]");
  await expect(ex).toHaveAttribute("data-abt", "random10|resolvent|1|no solution,52,413|52:0,0,0/68/4");
  await expect(async () => {
    await ex.getByRole("slider", { name: "cycle shown" }).fill("2");
    await ex.getByRole("slider", { name: "cycle shown" }).fill("3");
    await expect(ex).toHaveAttribute("data-abt", "random10|resolvent|1|no solution,52,413|3:6,0,2/3/2", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^nogood contents/ }).selectOption("view");
  await expect(ex).toHaveAttribute("data-abt", "random10|view|1|no solution,68,530|68:0,0,0/91/2");
  await ex.getByRole("combobox", { name: /^backtracking problem/ }).selectOption("planted10");
  await expect(ex).toHaveAttribute("data-abt", "planted10|view|1|solved,17,192|17:0,0,0/29/0");
  await lab.getByRole("button", { name: "Fewer than a fifth as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-abt-table]")).toHaveAttribute("data-abt-table", "planted10/30/0,0,0 planted15/30/0,0,0 planted20/30/0,0,0 random10/0/30,30,30 random15/3/27,27,27 random20/2/28,28,28");
});

test("the constraint lab's weak-commitment search promotes stuck agents", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-awc-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-awc]");
  await expect(ex).toHaveAttribute("data-awc", "queens8|1|solved,18,486,20|18:0,0,0/14/0");
  await expect(async () => {
    await ex.getByRole("slider", { name: "weak-commitment cycle shown" }).fill("4");
    await ex.getByRole("slider", { name: "weak-commitment cycle shown" }).fill("5");
    await expect(ex).toHaveAttribute("data-awc", "queens8|1|solved,18,486,20|5:14,10,0/4/3", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^weak-commitment problem/ }).selectOption("random10");
  await expect(ex).toHaveAttribute("data-awc", "random10|1|no solution,137,5702,383|137:0,0,0/132/4");
  await ex.getByRole("combobox", { name: /^weak-commitment problem/ }).selectOption("planted10");
  await expect(ex).toHaveAttribute("data-awc", "planted10|1|solved,6,139,6|6:0,0,0/3/0");
  await lab.getByRole("button", { name: "Weak commitment needs less than half as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-awc-table]")).toHaveAttribute("data-awc-table", "queens8/27,18 queens12/136,51 queens16/261,42 planted10/5,6 planted20/12,10 planted40/37,46 random10/36,80 random15/65,101 random20/92,184");
});

test("the constraint lab's limited discrepancy search runs iterations against depth-first backtracking", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-lds-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-lds]");
  await expect(ex).toHaveAttribute("data-lds", "queens12|lds|1|172,1|261");
  await ex.getByRole("combobox", { name: /^tree search method/ }).selectOption("ldsRank");
  await expect(ex).toHaveAttribute("data-lds", "queens12|ldsRank|1|75,2|261");
  await expect(async () => {
    await ex.getByRole("slider", { name: "heuristic seed" }).fill("3");
    await ex.getByRole("slider", { name: "heuristic seed" }).fill("4");
    await expect(ex).toHaveAttribute("data-lds", "queens12|ldsRank|5|538,3|265", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("slider", { name: "heuristic seed" }).fill("0");
  await ex.getByRole("combobox", { name: /^discrepancy problem/ }).selectOption("queens20");
  await expect(ex).toHaveAttribute("data-lds", "queens20|ldsRank|1|804,2|1367");
  await lab.getByRole("button", { name: "Depth-first backtracking, clearly", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-lds-table]")).toHaveAttribute("data-lds-table", "queens12/28:30:30:30,17:29:30:30,21:30:30:30 queens20/10:25:29:30,0:6:22:30,7:17:25:30 colour30/29:30:30:30,30:30:30:30,30:30:30:30 colour60/15:24:27:30,12:18:25:30,12:21:27:30 colour100/2:3:10:27,2:5:5:16,2:3:7:18");
});

test("the constraint lab's randomised restarts cut long runs short and compare cutoffs", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-restart-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-restart]");
  await expect(ex).toHaveAttribute("data-restart", "colour100|doubling100|2|1357,4|185,17");
  await ex.getByRole("combobox", { name: /^restart strategy/ }).selectOption("none");
  await expect(ex).toHaveAttribute("data-restart", "colour100|none|2|49497,1|185,17");
  await ex.getByRole("combobox", { name: /^restart strategy/ }).selectOption("fixed1000");
  await expect(ex).toHaveAttribute("data-restart", "colour100|fixed1000|2|1746,2|185,17");
  await ex.getByRole("combobox", { name: /^restart strategy/ }).selectOption("none");
  await ex.getByRole("combobox", { name: /^restart problem/ }).selectOption("colour60");
  await expect(ex).toHaveAttribute("data-restart", "colour60|none|2|117,1|60,30");
  await ex.getByRole("combobox", { name: /^restart problem/ }).selectOption("colour100");
  await ex.getByRole("combobox", { name: /^restart strategy/ }).selectOption("fixed100");
  await expect(async () => {
    await ex.getByRole("slider", { name: "restart instance" }).fill("3");
    await ex.getByRole("slider", { name: "restart instance" }).fill("4");
    await expect(ex).toHaveAttribute("data-restart", "colour100|fixed100|5|800,8|100,30", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Between half and nine tenths", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-restart-table]")).toHaveAttribute("data-restart-table", "colour60:none/30 colour60:fixed100/19 colour60:fixed300/26 colour60:fixed1000/27 colour60:fixed3000/30 colour60:doubling100/30 colour100:none/29 colour100:fixed100/6 colour100:fixed300/16 colour100:fixed1000/20 colour100:fixed3000/27 colour100:doubling100/30");
});

test("the constraint lab's iterative broadening runs passes of growing breadth", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-ib-lab]");
  await lab.scrollIntoViewIfNeeded();
  const tree = lab.locator("[data-breadth-tree]");
  await expect(tree).toHaveAttribute("data-breadth-tree", "2|8");
  await expect(async () => {
    await tree.getByRole("slider", { name: "tree pass breadth" }).fill("1");
    await tree.getByRole("slider", { name: "tree pass breadth" }).fill("3");
    await expect(tree).toHaveAttribute("data-breadth-tree", "3|27", { timeout: 1000 });
  }).toPass();
  const ex = lab.locator("[data-ib]");
  await expect(ex).toHaveAttribute("data-ib", "queens20|1|643,2|1367");
  await ex.getByRole("combobox", { name: /^broadening problem/ }).selectOption("colour60");
  await expect(ex).toHaveAttribute("data-ib", "colour60|1|2033,3|800");
  await ex.getByRole("combobox", { name: /^broadening problem/ }).selectOption("colour100");
  await expect(async () => {
    await ex.getByRole("slider", { name: "broadening seed" }).fill("4");
    await ex.getByRole("slider", { name: "broadening seed" }).fill("5");
    await expect(ex).toHaveAttribute("data-ib", "colour100|6|9332,3|4366", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "More, between 13 and 24", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ib-table]")).toHaveAttribute("data-ib-table", "queens12/30/0.337/30:30:30:30,29:30:30:30,30:30:30:30 queens20/30/0.32/16:25:30:30,27:30:30:30,30:30:30:30 colour30/30/0.062/29:30:30:30,30:30:30:30,30:30:30:30 colour60/28/0.036/14:23:27:30,15:23:25:30,13:23:26:30 colour100/24/0.059/2:5:11:25,2:5:9:25,0:2:10:22");
});

test("the meta lab's value of computation stops deliberating when no computation is worth its cost", async ({ page }) => {
  await page.goto("/meta-reasoning");
  const lab = page.locator("[data-voc-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-voc]");
  await expect(ex).toHaveAttribute("data-voc", "3|0.001|myopic|3|7,C,0.127|7");
  await ex.getByRole("combobox", { name: /^deliberation policy/ }).selectOption("lookahead");
  await expect(ex).toHaveAttribute("data-voc", "3|0.001|lookahead|3|33,D,0.856|33");
  await expect(async () => {
    await ex.getByRole("slider", { name: "deliberation step" }).fill("1");
    await ex.getByRole("slider", { name: "deliberation step" }).fill("0");
    await expect(ex).toHaveAttribute("data-voc", "3|0.001|lookahead|3|33,D,0.856|0", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^computation cost/ }).selectOption("0.1");
  await expect(ex).toHaveAttribute("data-voc", /^3\|0\.1\|lookahead\|3\|/);
  await lab.getByRole("button", { name: "Always 40 computations, clearly", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-voc-table]")).toHaveAttribute("data-voc-table", "1/0.001:lookahead 1/0.01:lookahead 1/0.03:myopic 1/0.1:myopic 3/0.001:lookahead 3/0.01:lookahead 3/0.03:lookahead 3/0.1:myopic");
});

test("the meta lab's bandit of computations compares UCB1 with the value of information", async ({ page }) => {
  await page.goto("/meta-reasoning");
  const lab = page.locator("[data-sc-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sc]");
  await expect(ex).toHaveAttribute("data-sc", "10|30|lookahead|2|B,0.000,1|30");
  await ex.getByRole("combobox", { name: /^pull rule/ }).selectOption("ucb1");
  await expect(ex).toHaveAttribute("data-sc", "10|30|ucb1|2|F,0.085,0|30");
  await expect(async () => {
    await ex.getByRole("slider", { name: "pulls made" }).fill("1");
    await ex.getByRole("slider", { name: "pulls made" }).fill("0");
    await expect(ex).toHaveAttribute("data-sc", "10|30|ucb1|2|F,0.085,0|0", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^pull rule/ }).selectOption("lookahead");
  await ex.getByRole("combobox", { name: /^number of arms/ }).selectOption("3");
  await ex.getByRole("combobox", { name: /^pulls allowed/ }).selectOption("100");
  await expect(ex).toHaveAttribute("data-sc", "3|100|lookahead|2|C,0.000,24|100");
  await lab.getByRole("button", { name: "The look-ahead rule, clearly", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sc-table]")).toHaveAttribute("data-sc-table", "3/30:lookahead/ucb1 3/100:lookahead/ucb1 3/300:ucb1/ucb1 10/30:lookahead/lookahead 10/100:lookahead/lookahead 10/300:lookahead/ucb1");
});

test("the meta lab's anytime monitor learns a profile and stops when going on no longer pays", async ({ page }) => {
  await page.goto("/meta-reasoning");
  const lab = page.locator("[data-mon-lab]");
  await lab.scrollIntoViewIfNeeded();
  await expect(lab.locator("[data-mon]")).toHaveAttribute("data-mon", "untrained");
  await expect(async () => {
    await lab.getByRole("button", { name: /Learn the profile/ }).click({ timeout: 1000 });
    await expect(lab.locator("[data-mon]")).toHaveAttribute("data-mon", "0.01|both|1|17,10,9|10", { timeout: 15000 });
  }).toPass();
  const ex = lab.locator("[data-mon]");
  await ex.getByRole("combobox", { name: /^state the monitor watches/ }).selectOption("length");
  await expect(ex).toHaveAttribute("data-mon", "0.01|length|1|17,13,9|13");
  await ex.getByRole("combobox", { name: /^cost per step/ }).selectOption("0.03");
  await expect(ex).toHaveAttribute("data-mon", "0.03|length|1|12,7,9|7");
  await expect(async () => {
    await ex.getByRole("slider", { name: "anytime step" }).fill("2");
    await ex.getByRole("slider", { name: "anytime step" }).fill("1");
    await expect(ex).toHaveAttribute("data-mon", "0.03|length|1|12,7,9|1", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "A real part (10% to 70%)", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mon-table]")).toHaveAttribute("data-mon-table", "0.001:2%/9% 0.003:20%/18% 0.01:45%/54% 0.03:49%/48%");
});

test("the search lab's explicit estimation search stays within its bound with fewer expansions than A*ε", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-ees-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ees]");
  await expect(ex).toHaveAttribute("data-ees", "life|2|ees|1|43,119,101|43");
  await ex.getByRole("combobox", { name: /^bounded search/ }).selectOption("aeps");
  await expect(ex).toHaveAttribute("data-ees", "life|2|aeps|1|495,126,101|495");
  await ex.getByRole("combobox", { name: /^cost model/ }).selectOption("random");
  await ex.getByRole("combobox", { name: /^suboptimality bound/ }).selectOption("3");
  await expect(ex).toHaveAttribute("data-ees", "random|3|aeps|1|451,110,110|451");
  await ex.getByRole("combobox", { name: /^bounded search/ }).selectOption("ees");
  await expect(ex).toHaveAttribute("data-ees", "random|3|ees|1|87,118,110|87");
  await expect(async () => {
    await ex.getByRole("slider", { name: "bounded-search expansions" }).fill("2");
    await ex.getByRole("slider", { name: "bounded-search expansions" }).fill("1");
    await expect(ex).toHaveAttribute("data-ees", "random|3|ees|1|87,118,110|1", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "More (by more than 20%)", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ees-table]")).toHaveAttribute("data-ees-table", "life/1.2:ees life/1.5:ees life/2:ees life/3:ees random/1.2:ees random/1.5:ees random/2:ees random/3:ees");
});

test("the search lab's potential search finds a path within the budget with fewer expansions than A*", async ({ page }) => {
  await page.goto("/search");
  const lab = page.locator("[data-pts-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-pts]");
  await expect(ex).toHaveAttribute("data-pts", "random|1.1|pts|1|121,110|71,110|71");
  await ex.getByRole("combobox", { name: /^bounded-cost search/ }).selectOption("astar");
  await expect(ex).toHaveAttribute("data-pts", "random|1.1|astar|1|121,110|182,110|182");
  await ex.getByRole("combobox", { name: /^grid costs/ }).selectOption("life");
  await ex.getByRole("combobox", { name: /^budget C/ }).selectOption("3");
  await expect(ex).toHaveAttribute("data-pts", "life|3|astar|1|303,101|132,101|132");
  await ex.getByRole("combobox", { name: /^bounded-cost search/ }).selectOption("pts");
  await expect(ex).toHaveAttribute("data-pts", "life|3|pts|1|303,101|32,163|32");
  await expect(async () => {
    await ex.getByRole("slider", { name: "bounded-cost expansions" }).fill("2");
    await ex.getByRole("slider", { name: "bounded-cost expansions" }).fill("1");
    await expect(ex).toHaveAttribute("data-pts", "life|3|pts|1|303,101|32,163|1", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Less than half as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-pts-table]")).toHaveAttribute("data-pts-table", "life/1.1:astar life/1.25:astar life/1.5:astar life/2:greedy life/3:greedy random/1.1:pts random/1.25:pts random/1.5:pts random/2:greedy random/3:greedy");
});

test("the MDP lab's LAO* expands only part of the grid and settles the start value", async ({ page }) => {
  await page.goto("/mdp");
  const lab = page.locator("[data-lao-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-lao]");
  await expect(ex).toHaveAttribute("data-lao", "near|1|distance|ilao|20,57,917|20|0.4308");
  await ex.getByRole("combobox", { name: /^LAO\* version/ }).selectOption("lao");
  await expect(ex).toHaveAttribute("data-lao", "near|1|distance|lao|51,50,3365|51|0.4308");
  await ex.getByRole("combobox", { name: /^LAO\* grid/ }).selectOption("room");
  await expect(ex).toHaveAttribute("data-lao", "room|1|distance|lao|62,61,8032|62|0.5540");
  await ex.getByRole("combobox", { name: /^LAO\* version/ }).selectOption("ilao");
  await expect(ex).toHaveAttribute("data-lao", "room|1|distance|ilao|25,76,1334|25|0.5540");
  await expect(async () => {
    await ex.getByRole("slider", { name: "LAO* step" }).fill("2");
    await ex.getByRole("slider", { name: "LAO* step" }).fill("1");
    await expect(ex).toHaveAttribute("data-lao", /^room\|1\|distance\|ilao\|25,76,1334\|1\|/, { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Fewer than 50", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-lao-table]")).toHaveAttribute("data-lao-table", "room/distance:rtdp room/loose:vi near/distance:ilao near/loose:vi far/distance:ilao far/loose:vi");
});

test("the RL lab's R-max explores on purpose and its greedy policy settles near-optimal", async ({ page }) => {
  await page.goto("/reinforcement");
  const guide = page.locator("[data-rl-guide]");
  await guide.getByText("Reading guide: the six tabs in order").click();
  await guide.getByRole("button", { name: "Planning with a model", exact: true }).click();
  const lab = page.locator("[data-rmax-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-rmax]");
  await expect(ex).toHaveAttribute("data-rmax", "rmax10|1|3500|1282.4|80|0.523");
  await ex.getByRole("combobox", { name: /^R-max learner/ }).selectOption("qeps");
  await expect(ex).toHaveAttribute("data-rmax", "qeps|1|11000|1057.3|80|0.514");
  await ex.getByRole("combobox", { name: /^R-max learner/ }).selectOption("rmax30");
  await expect(ex).toHaveAttribute("data-rmax", "rmax30|1|8750|948.7|80|0.528");
  await expect(async () => {
    await ex.getByRole("slider", { name: "R-max steps taken" }).fill("2");
    await ex.getByRole("slider", { name: "R-max steps taken" }).fill("1");
    await expect(ex).toHaveAttribute("data-rmax", /^rmax30\|1\|8750\|948\.7\|1\|/, { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Less (by more than 5%)", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-rmax-table]")).toHaveAttribute("data-rmax-table", "qeps:5 qopt:7 rmax1:1 rmax3:12 rmax10:27 rmax30:29");
});

test("the CSP lab's dom/wdeg ordering refutes an unsatisfiable core far sooner than dom/deg", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-wdeg-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-wdeg]");
  await expect(ex).toHaveAttribute("data-wdeg", "domwdeg|core|1|1883|1883|-1");
  await ex.getByRole("combobox", { name: /^variable ordering/ }).selectOption("domdeg");
  await expect(ex).toHaveAttribute("data-wdeg", /^domdeg\|core\|1\|6249\|1883\|\d+$/);
  await ex.getByRole("combobox", { name: /^variable ordering/ }).selectOption("dom");
  await expect(ex).toHaveAttribute("data-wdeg", /^dom\|core\|1\|79661\|1883\|\d+$/);
  await expect(async () => {
    await ex.getByRole("slider", { name: "weighting nodes shown" }).fill("2");
    await ex.getByRole("slider", { name: "weighting nodes shown" }).fill("1");
    await expect(ex).toHaveAttribute("data-wdeg", /^dom\|core\|1\|79661\|1\|\d+$/, { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Less than a fifth as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-wdeg-table]")).toHaveAttribute("data-wdeg-table", /core\/domdeg:29\/6608 core\/domwdeg:30\/872 /);
});

test("the CSP lab's maintaining arc consistency visits fewer nodes but can make more checks", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-mac-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-mac]");
  await expect(ex).toHaveAttribute("data-mac", "mac|domwdeg|pigeon|1|130|38945|65|49|45");
  await ex.getByRole("combobox", { name: /^look-ahead$/ }).selectOption("fc");
  await expect(ex).toHaveAttribute("data-mac", "fc|domwdeg|pigeon|1|641|10583|321|92|63");
  await ex.getByRole("combobox", { name: /^look-ahead ordering/ }).selectOption("domdeg");
  await expect(ex).toHaveAttribute("data-mac", "fc|domdeg|pigeon|1|4101|47058|1500|39|38");
  await expect(async () => {
    await ex.getByRole("slider", { name: "look-ahead node" }).fill("2");
    await ex.getByRole("slider", { name: "look-ahead node" }).fill("1");
    await expect(ex).toHaveAttribute("data-mac", "fc|domdeg|pigeon|1|4101|47058|1|294|236", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "MAC makes 1.25 to 3 times as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-mac-table]")).toHaveAttribute("data-mac-table", /pigeon\/fc\/domwdeg:30\/1061\/22933 pigeon\/mac\/domdeg:30\/418\/83291 pigeon\/mac\/domwdeg:30\/152\/46167 /);
});

test("the CSP lab's nogood recording learns from dead ends and a size limit keeps checks lowest", async ({ page }) => {
  await page.goto("/constraints");
  const lab = page.locator("[data-ng-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ng]");
  await expect(ex).toHaveAttribute("data-ng", "pigeon|size4|1|293|7448|88|2|empty");
  await ex.getByRole("combobox", { name: /^nogood learning/ }).selectOption("fc");
  await expect(ex).toHaveAttribute("data-ng", "pigeon|fc|1|4101|47058|0|0|other");
  await ex.getByRole("combobox", { name: /^nogood learning/ }).selectOption("all");
  await expect(ex).toHaveAttribute("data-ng", "pigeon|all|1|293|8364|167|2|empty");
  await ex.getByRole("combobox", { name: /^nogood instances/ }).selectOption("random");
  await ex.getByRole("combobox", { name: /^nogood learning/ }).selectOption("size4");
  await expect(ex).toHaveAttribute("data-ng", "random|size4|1|637|14066|103|15|solution");
  await lab.getByRole("button", { name: "More (by more than 10%)", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ng-table]")).toHaveAttribute("data-ng-table", /pigeon\/empty:30\/639\/13399\/0 .*pigeon\/size4:30\/618\/12279\/118 .*pigeon\/all:30\/541\/17199\/313$/);
});

test("the MDP lab's Bounded RTDP brackets V* between two bounds and stops once they meet", async ({ page }) => {
  await page.goto("/mdp");
  const lab = page.locator("[data-brtdp-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-brtdp]");
  await expect(ex).toHaveAttribute("data-brtdp", "near|1|distance|10|10|708|5|0.438|0.332");
  await ex.getByRole("combobox", { name: /^τ/ }).selectOption("2");
  await expect(ex).toHaveAttribute("data-brtdp", "near|1|distance|2|28|996|14|0.440|0.303");
  await ex.getByRole("combobox", { name: /^τ/ }).selectOption("10");
  await ex.getByRole("combobox", { name: /^Bounded RTDP grid/ }).selectOption("far");
  await expect(ex).toHaveAttribute("data-brtdp", "far|1|distance|10|56|8008|28|-0.448|-0.573");
  await lab.getByRole("button", { name: "One to five times as many", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-brtdp-table]")).toHaveAttribute("data-brtdp-table", /^room\/distance\/2:126\.8\/340 .*near\/distance\/10:322\.1\/667\.8 .*far\/loose\/50:45526\/45549\.8$/);
});

test("the Multi-Agent lab's CFR on Kuhn poker: the average converges, plain CFR's current strategy does not", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Hidden information", exact: true }).click();
  const lab = page.locator("[data-cfr-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-cfr]");
  await expect(ex).toHaveAttribute("data-cfr", "cfr|100|0.0257|0.2283|0.194");
  await ex.getByRole("combobox", { name: /^CFR version/ }).selectOption("cfrplus");
  await expect(ex).toHaveAttribute("data-cfr", "cfrplus|100|0.0012|0.0406|0.187");
  await expect(async () => {
    await ex.getByRole("slider", { name: "CFR iterations" }).fill("15");
    await ex.getByRole("slider", { name: "CFR iterations" }).fill("16");
    await expect(ex).toHaveAttribute("data-cfr", "cfrplus|10000|0.0000|0.0085|0.223", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "It never settles", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-cfr-table]")).toHaveAttribute("data-cfr-table", /^cfr\/average:0\.096209,0\.025675,0\.007269,0\.002318 cfr\/current:0\.190972,.* cfrplus\/current:0\.038973,0\.040624,0\.019432,0\.008542$/);
});

test("the RL lab's successor representation fixes only the cell next to its old route when a reward moves", async ({ page }) => {
  await page.goto("/reinforcement");
  await page.getByRole("button", { name: "Planning with a model: Dyna-Q", exact: true }).click();
  const lab = page.locator("[data-sr-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-sr]");
  await expect(ex).toHaveAttribute("data-sr", "1|6|0|LLLLLLRRRRR|LLLLLLLRRRR|LLLRRRRRRRR|0.262,0.176");
  await expect(async () => {
    await ex.getByRole("slider", { name: "visit-count cell" }).fill("8");
    await ex.getByRole("slider", { name: "visit-count cell" }).fill("7");
    await expect(ex).toHaveAttribute("data-sr", "1|7|0|LLLLLLRRRRR|LLLLLLLRRRR|LLLRRRRRRRR|0.210,0.983", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "relearning episodes" }).fill("10");
    await ex.getByRole("slider", { name: "relearning episodes" }).fill("11");
    await expect(ex).toHaveAttribute("data-sr", "1|7|2000|LLLRRRRRRRR|LLLRRRRRRRR|LLLRRRRRRRR|0.210,0.983", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "About one, next to where it already went right", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-sr-table]")).toHaveAttribute("data-sr-table", "sr:11/1.03/0,0,0.03,1/1408.5/30 q:11/0/0,0,0,0/1652/28 model:11/4/1,1,1,1/0/30");
});

test("the Multi-Agent lab's quiescence search follows forced moves past the depth limit", async ({ page }) => {
  await page.goto("/multi-agent");
  await page.getByRole("button", { name: "Game tree: minimax & alpha-beta", exact: true }).click();
  const lab = page.locator("[data-qs-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-qs]");
  await expect(ex).toHaveAttribute("data-qs", "corner|4|2|4|2081|3841|1760");
  await expect(async () => {
    await ex.getByRole("slider", { name: "quiescence depth limit" }).fill("4");
    await ex.getByRole("slider", { name: "quiescence depth limit" }).fill("3");
    await expect(ex).toHaveAttribute("data-qs", "corner|3|4|1|401|621|220", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^quiescence position/ }).selectOption("fork");
  await expect(async () => {
    await ex.getByRole("slider", { name: "quiescence depth limit" }).fill("2");
    await ex.getByRole("slider", { name: "quiescence depth limit" }).fill("1");
    await expect(ex).toHaveAttribute("data-qs", "fork|1|2|1|7|33|26", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "It draws, and chooses an optimal move in every position", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-qs-table]")).toHaveAttribute("data-qs-table", /^1p:3986\/4\.6\/draw\/draw 1q:4453\/6\.6\/draw\/draw .* 3q:4516\/47\/draw\/X 4p:4483\/83\/draw\/X 4q:4520\/99\.1\/draw\/draw .*6q:4520\/286\.2\/draw\/draw$/);
});

test("the Planning lab's enforced hill-climbing shows where helpful actions prune a needed move", async ({ page }) => {
  await page.goto("/planning");
  const lab = page.locator("[data-ehc-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-ehc]");
  await expect(ex).toHaveAttribute("data-ehc", "fuel3|helpful|5|1|6|1|1");
  await expect(ex.locator("[data-ehc-step]")).toContainText("Refuel(f1) was not helpful");
  await ex.getByRole("combobox", { name: /^successors/ }).selectOption("all");
  await expect(ex).toHaveAttribute("data-ehc", "fuel3|all|9|9|0|0|3");
  await expect(async () => {
    await ex.getByRole("slider", { name: "breadth-first search number" }).fill("3");
    await ex.getByRole("slider", { name: "breadth-first search number" }).fill("2");
    await expect(ex.locator("[data-ehc-step]")).toContainText("after 6 actions", { timeout: 1000 });
  }).toPass();
  await ex.getByRole("combobox", { name: /^hill-climbing problem/ }).selectOption("drone");
  await expect(ex).toHaveAttribute("data-ehc", "drone|all|3|2|4|1|2");
  await expect(async () => {
    await ex.getByRole("slider", { name: "breadth-first search number" }).fill("1");
    await ex.getByRole("slider", { name: "breadth-first search number" }).fill("2");
    await expect(ex.locator("[data-ehc-step]")).toContainText("dead end that h_FF did not detect", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Problems where a needed action only restores something the state still has, such as refuelling while some fuel is left", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-ehc-table]")).toContainText("1102");
});

test("the Reinforcement lab's Gittins index is found by calibration against a retirement pay", async ({ page }) => {
  await page.goto("/reinforcement");
  const lab = page.locator("[data-gittins-lab]");
  await lab.scrollIntoViewIfNeeded();
  const ex = lab.locator("[data-gittins]");
  await expect(ex).toHaveAttribute("data-gittins", "0.9|0|0|0.7029");
  await ex.getByRole("combobox", { name: /^Gittins discount/ }).selectOption("0.99");
  await expect(ex).toHaveAttribute("data-gittins", "0.99|0|0|0.8699");
  await expect(async () => {
    await ex.getByRole("slider", { name: "successes seen" }).fill("1");
    await ex.getByRole("slider", { name: "successes seen" }).fill("2");
    await expect(ex).toHaveAttribute("data-gittins", "0.99|2|0|0.9285", { timeout: 1000 });
  }).toPass();
  await expect(async () => {
    await ex.getByRole("slider", { name: "failures seen" }).fill("2");
    await ex.getByRole("slider", { name: "failures seen" }).fill("1");
    await expect(ex).toHaveAttribute("data-gittins", "0.99|2|1|0.8268", { timeout: 1000 });
  }).toPass();
  await lab.getByRole("button", { name: "Not reliably: with 2 arms Thompson sampling has lower regret, and with 5 arms the two are within noise", exact: true }).click();
  await lab.getByRole("button", { name: "Commit & reveal" }).click();
  await expect(lab.getByText(/^Correct\./)).toBeVisible();
  await expect(lab.locator("[data-gittins-table]")).toContainText("6.020");
});
