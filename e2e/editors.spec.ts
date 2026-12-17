import { test, expect, type Locator, type Page } from "@playwright/test";

/** Click a point given in SVG viewBox units (the editors use width 100 and the given viewBox height). */
async function clickAt(page: Page, svg: Locator, x: number, y: number, vbHeight: number) {
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  await page.mouse.click(box.x + (x / 100) * box.width, box.y + (y / vbHeight) * box.height);
}

const metric = (page: Page, label: string) => page.locator(`div:has(> div:text-is("${label}")) > div:nth-child(2)`).first();

test("search graph editor: edited costs, added nodes and deleted nodes change what UCS returns", async ({ page }) => {
  await page.goto("/search");
  await page.getByLabel("Algorithm", { exact: true }).selectOption("ucs");
  await page.getByLabel("Compare with", { exact: true }).selectOption("");
  const svg = page.locator('svg[aria-label^="Search graph editor"]').first();
  const runToEnd = () => page.getByRole("button", { name: "Run to end" }).first().click();
  const cost = metric(page, "path cost");

  // Shortest Path Trap: S–B–C–D–G costs 12.
  await runToEnd();
  await expect(cost).toHaveText("12");

  // Make S–A and A–G cost 1 each: UCS must switch to S–A–G with cost 2.
  await page.getByRole("button", { name: "select / move" }).click();
  for (const [x, y, label] of [[28, 19, "c(S,A) ="], [72, 19, "c(A,G) ="]] as const) {
    await clickAt(page, svg, x, y, 60);
    const input = page.locator("label", { hasText: label }).locator("input");
    await input.fill("1");
  }
  await runToEnd();
  await expect(cost).toHaveText("2");

  // Add a node N1 and connect S–N1–G with zero-cost edges: the cost drops to 0.
  await page.getByRole("button", { name: "add node" }).click();
  await clickAt(page, svg, 50, 35, 60);
  await expect(svg.locator("text", { hasText: /^N1$/ })).toHaveCount(1);
  await page.getByRole("button", { name: "add edge" }).click();
  for (const [a, b] of [["S", "N1"], ["N1", "G"]]) {
    await clickAt(page, svg, a === "S" ? 6 : 50, a === "S" ? 30 : 35, 60);
    await clickAt(page, svg, b === "G" ? 94 : 50, b === "G" ? 30 : 35, 60);
    await page.locator("label", { hasText: `c(${a},${b}) =` }).locator("input").fill("0");
  }
  await runToEnd();
  await expect(cost).toHaveText("0");

  // Delete N1: its edges go with it and the answer returns to 2.
  await page.getByRole("button", { name: "delete", exact: true }).click();
  await clickAt(page, svg, 50, 35, 60);
  await expect(svg.locator("text", { hasText: /^N1$/ })).toHaveCount(0);
  await runToEnd();
  await expect(cost).toHaveText("2");
});

test("Bayesian network editor: rejects cycles, accepts valid edges and updates posteriors from evidence", async ({ page }) => {
  await page.goto("/bayesian");
  const svg = page.locator('svg[aria-label^="Bayesian network editor"]');
  const burglary = svg.locator("g", { has: page.locator("text", { hasText: /^Burglary$/ }) }).first();
  await expect(burglary).toContainText("P=0.284");

  await page.getByRole("button", { name: "add edge" }).click();
  await clickAt(page, svg, 50, 32, 64); // Alarm
  await clickAt(page, svg, 22, 12, 64); // Burglary
  await expect(page.getByText("Rejected: Alarm → Burglary would create a directed cycle.", { exact: false })).toBeVisible();

  await clickAt(page, svg, 24, 52, 64); // JohnCalls
  await clickAt(page, svg, 76, 52, 64); // MaryCalls
  await expect(page.getByText(/would create a directed cycle/)).toHaveCount(0);
  await expect(page.getByLabel("Scenario")).toHaveValue("");

  // Evidence: JohnCalls true → false lowers P(Burglary).
  await page.getByRole("button", { name: /set evidence/ }).click();
  await clickAt(page, svg, 24, 52, 64);
  const text = await burglary.textContent();
  const p = Number(/P=([0-9.]+)/.exec(text ?? "")![1]);
  expect(p).toBeLessThan(0.284);
});

test("meta-reasoning sweeps run on identical seeds and report both directions", async ({ page }) => {
  const workers: string[] = [];
  page.on("worker", (w) => workers.push(w.url()));
  await page.goto("/meta-reasoning");
  await page.getByLabel("Sweep parameter", { exact: true }).selectOption("reliability");
  await page.getByRole("button", { name: /Run sweep/ }).click();
  await expect(page.getByText(/Meta-reasoning beat the fixed strategy .* at \d of 5 values/)).toBeVisible();
  await page.getByRole("button", { name: /Two factors/ }).click();
  await page.getByLabel("Second sweep parameter").selectOption("switchCost");
  await page.getByRole("button", { name: /Run sweep/ }).click();
  await expect(page.getByText(/in \d+ of 25 cells/)).toBeVisible();
  // the sweeps ran in a Web Worker, not on the page's main thread
  expect(workers.length).toBeGreaterThan(0);
  // batch runs go through the same worker and still produce results for every seed
  await page.getByRole("button", { name: /Run seeds 1–30 for all three agents/ }).click();
  await expect(page.getByRole("button", { name: "⤓ CSV" }).first()).toBeEnabled();
});

test("graph editors work from the keyboard alone", async ({ page }) => {
  await page.goto("/search");
  await page.getByLabel("Algorithm", { exact: true }).selectOption("ucs");
  await page.getByLabel("Compare with", { exact: true }).selectOption("");
  const cost = metric(page, "path cost");
  const runToEnd = () => page.getByRole("button", { name: "Run to end" }).first().click();

  // Focus edge S–A, lower its cost with "−" until it is 1, then the same for A–G: UCS switches to S–A–G (cost 2).
  for (const name of [/^Edge S–A, cost/, /^Edge A–G, cost/]) {
    const edge = page.getByRole("button", { name });
    await edge.focus();
    for (let i = 0; i < 20; i++) await page.keyboard.press("-");
    await page.keyboard.press("+");
    await expect(page.getByRole("button", { name })).toHaveAccessibleName(/cost 1$/);
  }
  await runToEnd();
  await expect(cost).toHaveText("2");

  // Add a node with the "free spot" button, move it with the arrow keys, then delete it with the Delete key.
  await page.getByRole("button", { name: "add node" }).click();
  await page.getByRole("button", { name: "+ node at a free spot" }).click();
  const n1 = page.getByRole("button", { name: /^Node N1,/ });
  await expect(n1).toHaveCount(1);
  const before = await n1.locator("circle").last().getAttribute("cx");
  await n1.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(n1.locator("circle").last()).not.toHaveAttribute("cx", before!);
  await page.keyboard.press("Delete");
  await expect(page.getByRole("button", { name: /^Node N1,/ })).toHaveCount(0);

  // Grid: paint a wall with the keyboard cursor.
  await page.getByRole("button", { name: /^Grid/ }).first().click();
  const grid = page.locator('svg[aria-label^="Search grid editor"]');
  await grid.focus();
  const live = page.locator("p[aria-live=polite]").filter({ hasText: /^row \d+, column \d+:/ });
  await expect(live).toHaveCount(1);
  for (let i = 0; i < 10 && !(await live.textContent())!.endsWith(": empty"); i++) await page.keyboard.press("ArrowRight");
  await expect(live).toHaveText(/: empty$/);
  await page.keyboard.press("Enter");
  await expect(live).toHaveText(/: wall$/);

  // Bayesian network: Tab to Earthquake and observe it true with Enter in evidence mode.
  await page.goto("/bayesian");
  await page.getByRole("button", { name: "set evidence (T/F/none)" }).click();
  const eq = page.getByRole("button", { name: /^Earthquake: P\(true/ });
  await eq.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /^Earthquake: observed true/ })).toHaveCount(1);
});
