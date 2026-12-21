import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { leftovers, visible } from "./zhRender";
import { DisagreementView, FifthTryPlanView, FifthTryResult, NextReplicationView, Try2PlanView, Try2Result, disagreementSummary, try2Plan, ReplicationResult, RuleStory, SequentialReplicationResult, StopEstimateCoverage, TrySequenceView, fifthPlan } from "@/labs/meta-reasoning/ReplicationViews";
import { PriorCvPanel } from "@/labs/meta-reasoning/PriorCvPanel";
import { DEFAULT_PORTFOLIO, FIFTH_TEST, TRY2_TEST, type PreregisteredReport } from "@/lib/algorithms/portfolio";

// render in Chinese: the server snapshot of a zustand store is its initial state, so the language is mocked instead
vi.mock("@/store/settings", () => ({ useSettings: (sel: (s: { lang: string }) => unknown) => sel({ lang: "zh" }) }));

/** method and test names that stay as they are in Chinese text */
const ALLOWED = new Set(["SPRT", "Wald", "Beta", "Holm", "Wilson", "bootstrap", "goal", "count", "h_FF", "FF", "ff", "gc", "work", "LM", "cut", "add"]);

// shaped like the replication's real report: 16 rescues and 6 losses on seeds 781–1380
const repl: PreregisteredReport = {
  rule: { feature: "ff", threshold: 5.5, below: "ff", above: "gc" },
  trainSeeds: [1, 180],
  testSeeds: [781, 1380],
  instances: 600,
  selOnly: 16,
  priorOnly: 6,
  failedRule: 264,
  failedPrior: 274,
  rescuable: 98,
  diff: { mean: -3.45, half: 3.48 },
  diffBoot: { lo: -6.9, hi: 0.1 },
  trainInstances: 180,
  trainSelOnly: 9,
  trainPriorOnly: 1,
  outcomes: [...Array(16).fill(1), ...Array(6).fill(-1), ...Array(578).fill(0)],
};

describe("the meta lab's replication in Chinese mode", () => {
  it("the replication's result, failed or clear, leaves no English outside the kept terms", () => {
    for (const prediction of ["clear", "direction", "reversed"] as const) {
      const text = visible(createElement(ReplicationResult, { report: repl, prediction }));
      expect(text).toContain("复现失败");
      expect(leftovers(text, ALLOWED)).toEqual([]);
    }
    const clear = visible(createElement(ReplicationResult, { report: { ...repl, selOnly: 20, priorOnly: 3 }, prediction: "clear" }));
    expect(clear).toContain("复现支持这个效应");
    expect(leftovers(clear, ALLOWED)).toEqual([]);
  });

  it("the fixed and sequential next replication leaves no English outside the kept terms, at every shrinkage", () => {
    for (const a of [0, 4, 16]) {
      const text = visible(createElement(NextReplicationView, { a, prediction: "half" }));
      expect(text).toContain("序贯检验");
      expect(leftovers(text, ALLOWED)).toEqual([]);
    }
  });

  it("the sequential replication's result, however it ends, leaves no English outside the kept terms", () => {
    const base = { rule: repl.rule, start: 1381, last: 1532, seeds: 152, looks: Array(8).fill(1) as (1 | -1)[], decision: "effect" as const, rescues: 8, losses: 0, llr: 3.144 };
    for (const decision of ["effect", "none", "undecided"] as const) {
      const text = visible(createElement(SequentialReplicationResult, { report: { ...base, decision }, prediction: "effect", a: 4, p1: 40 / 54 }));
      expect(text).toContain("序贯复现");
      expect(leftovers(text, ALLOWED)).toEqual([]);
    }
  });

  it("the budget of the four tries leaves no English outside the kept terms", () => {
    for (const prediction of ["none", "one", "more"] as const) {
      const text = visible(createElement(TrySequenceView, { prediction }));
      expect(text).toContain("误报");
      expect(leftovers(text, ALLOWED)).toEqual([]);
    }
  });

  it("the rule's whole story lists every test in order, with numbers from the records, and no English outside the kept terms", () => {
    const text = visible(createElement(RuleStory, { go: () => undefined }));
    expect(text).toContain("完整经过");
    expect(leftovers(text, ALLOWED)).toEqual([]);
    const html = renderToStaticMarkup(createElement(RuleStory, { go: () => undefined }));
    const steps = [...html.matchAll(/data-select-story-step="([^"]+)" data-numbers="([^"]+)"/g)].map((m) => `${m[1]}=${m[2]}`);
    expect(steps).toEqual([
      "tuned=10 / 0",
      "fresh=4 / 2",
      "prereg=6 / 1 · p = 0.125",
      "achieved=81% → 60.8%",
      "powered=14 / 3 · p = 0.013",
      "guard=600",
      "replication=16 / 6 · p = 0.052",
      "next=950 · SPRT ≈ 459",
      "sequential=8 / 0 · 0.92 (0.63–1)",
      "sequence=10.9%",
      "fifth=48 / 21 · p = 0.002",
      "try2=85 / 32 · p &lt; 0.001",
    ]);
  });

  it("the fifth try's plan is 1,120 seeds at α = 2.5%, ending where the seeds the lab runs end", () => {
    const f = fifthPlan();
    expect([f.n, f.alpha, f.start, f.last, f.at5]).toEqual([1120, 0.025, FIFTH_TEST[0], FIFTH_TEST[1], 950]);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0.025, 12);
  });

  it("the fifth try's plan and result, and the coverage check, leave no English outside the kept terms", () => {
    const fifth = { ...repl, testSeeds: [1533, 2652] as [number, number], instances: 1120, selOnly: 48, priorOnly: 21, outcomes: [...Array(48).fill(1), ...Array(21).fill(-1), ...Array(1051).fill(0)] };
    const texts = [visible(createElement(FifthTryPlanView))];
    for (const prediction of ["clear", "direction", "reversed"] as const) texts.push(visible(createElement(FifthTryResult, { report: fifth, prediction })));
    texts.push(visible(createElement(FifthTryResult, { report: { ...fifth, selOnly: 30, priorOnly: 21 }, prediction: "clear" })));
    texts.push(visible(createElement(FifthTryResult, { report: { ...fifth, selOnly: 20, priorOnly: 21 }, prediction: "clear" })));
    for (const prediction of ["everywhere", "mostly", "nobetter"] as const) texts.push(visible(createElement(StopEstimateCoverage, { p1: 40 / 54, cap: 37, prediction })));
    expect(texts[1]).toContain("第五次尝试通过");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
  });

  it("try 2's plan is 2,540 seeds at α = 1.25% from the pilot at 300, ending where the lab's seeds end", () => {
    const f = try2Plan();
    expect([f.n, f.alpha, f.start, f.last, f.pilot.rescued, f.pilot.lost]).toEqual([2540, 0.0125, TRY2_TEST[0], TRY2_TEST[1], 10, 2]);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0.0125, 12);
  });

  it("try 2 and the exploratory look leave no English outside the kept terms", () => {
    const base = { cfg: { domain: "blocks" as const, blocks: 7, balls: 4, locations: 6, trucks: 2, packages: 3 }, rule: repl.rule, budget: 300, trainSeeds: [1, 180] as [number, number], testSeeds: [2653, 5192] as [number, number], instances: 2540, rescuable: 525, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(Try2PlanView))];
    for (const [selOnly, priorOnly] of [[85, 32], [40, 32], [20, 32]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(Try2Result, { report: { ...base, selOnly, priorOnly }, prediction })));
    const ds = [
      { seed: 1, outcome: 1 as const, h0: { gc: 2, ff: 5, lmcut: 4 }, rule: "ff" as const, prior: "gc" as const },
      { seed: 2, outcome: -1 as const, h0: { gc: 4, ff: 6, lmcut: 5 }, rule: "gc" as const, prior: "ff" as const },
      { seed: 3, outcome: 1 as const, h0: { gc: 6, ff: 9, lmcut: 7 }, rule: "gc" as const, prior: "ff" as const },
    ];
    texts.push(visible(createElement(DisagreementView, { report: { ...repl, disagreements: ds } })));
    expect(texts[1]).toContain("第 2 次尝试通过");
    expect(texts[texts.length - 1]).toContain("探索性");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const sum = disagreementSummary(ds, repl.rule);
    expect([sum.below, sum.above]).toEqual([{ rescued: 1, lost: 0 }, { rescued: 1, lost: 1 }]);
    expect(sum.pairs).toEqual([{ pair: "ff>gc", rescued: 1, lost: 0 }, { pair: "gc>ff", rescued: 1, lost: 1 }]);
  });

  it("the panel's controls and introductions leave no English outside the kept terms", () => {
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const text = visible(createElement(PriorCvPanel, { cfg, params: { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 } }));
    expect(text).toContain("运行保存的复现");
    expect(leftovers(text, ALLOWED)).toEqual([]);
  });
});
