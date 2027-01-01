import { describe, expect, it, vi } from "vitest";
import { round } from "@/lib/statistics/stats";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { leftovers, visible } from "./zhRender";
import { PreregTable, preregMarkdown } from "@/labs/meta-reasoning/FindingsPanel";
import { PatternBoundsView, plannedPatternBounds, patternBand, GapBoundView, plannedGapBound, boundBand, powerBand, AgreePowerView, agreePowerRows, agreeInputs, WindowHeterogeneityView, windowHeterogeneity, PlannedAgreementView, HeteroCheckView, heteroCounts, WindowIntervalsView, windowIntervals, WindowSpreadView, windowSpread, windowOutcome, RunsView, orderOutcome, lowEndSplit, LowEndSplitView, SeedLedgerView, GrowthView, growthOutcome, ruleLabel, SizesSummaryView, sizeSummary, LowTailSplitView, lowTailNarrowing, BottomShareView, bottomOutcome, ffSetLabel, FFPositionView, ffPosition, LowTailView, NextTestView, nextTestCandidates, SizesComparedView, sizesAcross, DeferLookView, deferOutcome, deferTestSize, SizeByFFView, SizeTestPlanView, SizeTestResult, sizeTestPlan, SizeLookView, sizeOutcome, AwareResult, awareOutcome, ThreeWayPlanView, ThreeWay325PlanView, ThreeWayResult, threeWayPlan, CellLookView, cellBands, cellBand, Improved4PlanView, Improved4Result, improved4Plan, CurvesComparedView, curvesCompared, Improved3PlanView, Improved3Result, improved3Plan, Improved2PlanView, Improved2Result, ImprovedEstimateView, improved2Plan, estimateBand, CurveByFF, ImprovedPlanView, ImprovedResult, improvedPlan, curveSides, BudgetCurveView, Try3PlanView, Try3Result, try3Plan, curveTrend, selectionStudyMarkdown, sequenceAdjusted, DisagreementView, FifthTryPlanView, FifthTryResult, NextReplicationView, Try2PlanView, Try2Result, disagreementSummary, try2Plan, ReplicationResult, RuleStory, SequentialReplicationResult, StopEstimateCoverage, TrySequenceView, fifthPlan } from "@/labs/meta-reasoning/ReplicationViews";
import { PriorCvPanel } from "@/labs/meta-reasoning/PriorCvPanel";
import { SIZE_TEST, SIZE_LOOK_TEST, AWARE_TEST, THREEWAY2_TEST, THREEWAY325_TEST, THREEWAY_TEST, ESTIMATE_TEST, IMPROVED_CURVE_TEST, IMPROVED3_TEST, IMPROVED4_TEST, IMPROVED2_TEST, IMPROVED_TEST, CURVE_TEST, DEFAULT_PORTFOLIO, FIFTH_TEST, TRY2_TEST, TRY3_TEST, signTestP, type PreregisteredReport } from "@/lib/algorithms/portfolio";
import { PATTERN_BOUNDS, AGREE_POWER_DETECTED, WINDOW_ROWS, RUNS_ROWS, FIXED_RULE_ROWS, GROWTH_ROWS, FITTED_LOOK_ROWS, BOTTOM_LOOK_ROWS, SIZE7_META, LOWTAIL_META, LOWTAIL_ROWS, SIZE10_META, SIZE10_ROWS, SIZE10_BYFF, DEFER_LOOK_ROWS, SIZE_LOOK_BYFF, SIZE_LOOK_ROWS, AWARE_ROWS, CURVE_ROWS, IMPROVED_CURVE_ROWS } from "@/data/findings";
import { GLOSSARY, PracticeLinkView, ReviewMissedView, StudyPage, studyDecisions, studyMarkdown, alphaGroups } from "@/labs/meta-reasoning/StudyPage";
import { StudySummaryPage, studySummary, summaryMarkdown } from "@/labs/meta-reasoning/StudySummary";
import { METHOD_SOURCES, SECTION_LABEL, methodSourceHref, practiceHref, sectionQuestions, sectionScore, missedStudyQuestions } from "@/data/questions/sources";
import { QUESTIONS } from "@/data/questions/bank";
import { VocExplorer, VocLab, VocTable } from "@/labs/meta-reasoning/VocLab";
import { SelectComputationLab, SelectExplorer, SelectTable } from "@/labs/meta-reasoning/SelectComputationLab";
import { AnytimeMonitorLab, MonitorExplorer, MonitorTable } from "@/labs/meta-reasoning/AnytimeMonitorLab";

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
      "try3=30 / 7 · p &lt; 0.001",
      "improved=18 / 0 · p &lt; 0.001",
      "improved2=11 / 3 · p = 0.057",
      "improved3=18 / 2 · p &lt; 0.001",
      "improved4=18 / 2 · p &lt; 0.001",
      "threeway=30 / 6 · p &lt; 0.001",
      "threeway2=19 / 3 · p &lt; 0.001",
      "threeway325=31 / 12 · p = 0.005",
      "size450=33 / 6 · p &lt; 0.001",
      "size10=25 / 6 · p &lt; 0.001",
      "lowtail7=15 / 3 · p = 0.008",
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

  it("try 3's plan is 1,120 seeds at α = 1.25% from the exploratory pilot, and it spends the rest of the sequence", () => {
    const f = try3Plan();
    expect([f.n, f.alpha, f.start, f.last, f.pilot.rescued, f.pilot.lost, f.share]).toEqual([1120, 0.0125, TRY3_TEST[0], TRY3_TEST[1], 28, 4, 0.8]);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0, 12);
    // weighted Holm over the sequence: try 2 (weight 1/4) first, then try 3 (1/4), then the fifth try (1/2)
    const h = sequenceAdjusted(signTestP(30, 7));
    expect(h.get(2)).toBeCloseTo(4 * signTestP(85, 32), 12);
    expect(h.get(3)).toBeCloseTo(3 * signTestP(30, 7), 12);
    expect(h.get(1)).toBeCloseTo(Math.max(h.get(3)!, signTestP(48, 21)), 12);
    expect([1, 2, 3].every((i) => h.get(i)! < 0.05)).toBe(true);
  });

  it("try 3, the estimation curve and the summary button leave no English outside the kept terms", () => {
    const rule = { feature: "ff" as const, threshold: 5.5, below: "ff" as const, above: "gc" as const };
    const base = { cfg: { domain: "blocks" as const, blocks: 7, balls: 4, locations: 6, trucks: 2, packages: 3 }, rule, variant: { ...rule, threshold: 6.5 }, testSeeds: TRY3_TEST, instances: 1120, differ: 100, outcomes: [] as (1 | -1 | 0)[], vsPrior: { rescued: 18, lost: 0 } };
    const texts = [visible(createElement(Try3PlanView))];
    for (const [variantOnly, originalOnly] of [[30, 7], [12, 7], [5, 7]]) for (const prediction of ["clear", "reversed"] as const) texts.push(visible(createElement(Try3Result, { report: { ...base, variantOnly, originalOnly }, prediction })));
    const curve = { cfg: base.cfg, rule, instances: 1000, rows: CURVE_ROWS.map((x) => ({ budget: x.budget, selOnly: x.rescued, priorOnly: x.lost, rescuable: 0, failedRule: 0, failedPrior: 0 })) };
    for (const prediction of ["falls", "flat", "rises"] as const) texts.push(visible(createElement(BudgetCurveView, { report: curve, prediction })));
    expect(texts[1]).toContain("第 3 次尝试通过");
    expect(texts[texts.length - 1]).toContain("估计");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(BudgetCurveView, { report: curve, prediction: "falls" }));
    expect(html).toContain('data-outcome="falls"');
    expect(html).toContain('data-rows="250:49/8|300:38/9|325:34/11|350:29/11|375:27/11"');
    expect(html).toContain(`${CURVE_TEST[0]}–${CURVE_TEST[1]}`);
  });

  it("the improved rule's plan is 260 seeds at α = 2.5% from its counts on try 3's seeds, leaving 2.5% for try 2", () => {
    const f = improvedPlan();
    expect([f.n, f.alpha, f.start, f.last, f.pilot.rescued, f.pilot.lost]).toEqual([260, 0.025, IMPROVED_TEST[0], IMPROVED_TEST[1], 67, 6]);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0.025, 12);
  });

  it("the improved rule's views, the curve split by h_FF and the Chinese study summary leave no English outside the kept terms", () => {
    const rule = { feature: "ff" as const, threshold: 5.5, below: "ff" as const, above: "gc" as const };
    const base = { cfg: { domain: "blocks" as const, blocks: 7, balls: 4, locations: 6, trucks: 2, packages: 3 }, rule, variant: { ...rule, threshold: 6.5 }, testSeeds: IMPROVED_TEST, instances: 260, differ: 14, variantOnly: 14, originalOnly: 0, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(ImprovedPlanView))];
    for (const [rescued, lost] of [[18, 0], [9, 5], [3, 5]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(ImprovedResult, { report: { ...base, vsPrior: { rescued, lost } }, prediction })));
    const byFF = [
      [{ ff: 5, rescued: 18, lost: 0 }, { ff: 7, rescued: 9, lost: 3 }],
      [{ ff: 5, rescued: 15, lost: 0 }, { ff: 7, rescued: 1, lost: 5 }],
    ];
    const curve = { cfg: base.cfg, rule, instances: 1000, rows: [250, 375].map((budget, i) => ({ budget, selOnly: byFF[i].reduce((a, c) => a + c.rescued, 0), priorOnly: byFF[i].reduce((a, c) => a + c.lost, 0), rescuable: 0, failedRule: 0, failedPrior: 0, byFF: byFF[i] })) };
    texts.push(visible(createElement(CurveByFF, { report: curve })));
    texts.push(selectionStudyMarkdown((_en, zh) => zh));
    expect(texts[1]).toContain("第 1 次尝试通过");
    expect(texts[texts.length - 2]).toContain("探索性");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    expect(curveSides(curve).map((x) => `${x.budget}:${x.below.rescued}/${x.below.lost}:${x.above.rescued}/${x.above.lost}`)).toEqual(["250:18/0:9/3", "375:15/0:1/5"]);
    const html = renderToStaticMarkup(createElement(CurveByFF, { report: curve }));
    expect(html).toContain('data-select-curve-ff="250:18/0:9/3|375:15/0:1/5"');
    expect(html).toContain('data-swing="7"');
  });

  it("the improved rule's estimation curve in Chinese: no English outside the kept terms, its rows, and the comparison with the original curve", () => {
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const curve = { cfg, rule, instances: 1000, rows: IMPROVED_CURVE_ROWS.map((x) => ({ budget: x.budget, selOnly: x.rescued, priorOnly: x.lost, rescuable: 0, failedRule: 0, failedPrior: 0 })) };
    const texts = (["falls", "flat", "rises"] as const).map((prediction) => visible(createElement(BudgetCurveView, { report: curve, prediction, seeds: IMPROVED_CURVE_TEST, improved: true })));
    expect(texts[0]).toContain("改进规则的比例");
    expect(texts[0]).toContain("都更高");
    expect(texts[0]).toContain(`${IMPROVED_CURVE_TEST[0]}–${IMPROVED_CURVE_TEST[1]}`);
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(BudgetCurveView, { report: curve, prediction: "falls", seeds: IMPROVED_CURVE_TEST, improved: true }));
    expect(html).toContain('data-select-curve-result="improved"');
    expect(html).toContain('data-rows="250:62/5|300:54/7|325:57/10|350:57/11|375:51/13"');
    expect(html).toContain('data-outcome="falls"');
  });

  it("the improved rule's try 2 is 270 seeds at α = 2.5% from its pilot at 300, and spends the rest of its sequence", () => {
    const f = improved2Plan();
    expect([f.n, f.alpha, f.start, f.last, f.pilot.rescued, f.pilot.lost]).toEqual([270, 0.025, IMPROVED2_TEST[0], IMPROVED2_TEST[1], 56, 4]);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0, 12);
    expect([estimateBand(0.95), estimateBand(0.9), estimateBand(0.8), estimateBand(0.79)]).toEqual(["high", "mid", "mid", "low"]);
  });

  it("the improved rule's try 2 and the estimate leave no English outside the kept terms", () => {
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 7, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const base = { cfg, rule, budget: 300, trainSeeds: [1, 180] as [number, number], testSeeds: IMPROVED2_TEST, instances: 270, rescuable: 40, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(Improved2PlanView))];
    for (const [selOnly, priorOnly] of [[11, 3], [20, 2], [2, 3]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(Improved2Result, { report: { ...base, selOnly, priorOnly }, prediction })));
    const est = { cfg, rule: { ...rule, threshold: 5.5 }, variant: rule, testSeeds: ESTIMATE_TEST, instances: 2000, differ: 70, variantOnly: 54, originalOnly: 7, outcomes: [] as (1 | -1 | 0)[], vsPrior: { rescued: 108, lost: 8 } };
    for (const prediction of ["high", "mid", "low"] as const) texts.push(visible(createElement(ImprovedEstimateView, { report: est, prediction })));
    expect(texts[1]).toContain("第 2 次尝试按其规则不通过");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(Improved2Result, { report: { ...base, selOnly: 11, priorOnly: 3 }, prediction: "direction" }));
    expect(html).toContain('data-select-improved2-verdict="direction"');
    expect(html).toContain('data-holm="0|0.0574"');
    const eh = renderToStaticMarkup(createElement(ImprovedEstimateView, { report: est, prediction: "high" }));
    expect(eh).toContain('data-ci="0.931|0.87|0.965"');
  });

  it("the new try at 300 is 350 seeds at α = 2.5%, sized from the improved curve's 300 row on fresh seeds, leaving 2.5%", () => {
    const f = improved3Plan();
    expect([f.n, f.alpha, f.start, f.last, f.pilot.rescued, f.pilot.lost]).toEqual([350, 0.025, IMPROVED3_TEST[0], IMPROVED3_TEST[1], 54, 7]);
    // (54 + 4) / (61 + 8): shrunk towards a coin flip with a = 4
    expect(f.share).toBeCloseTo(58 / 69, 12);
    expect(f.rate).toBeCloseTo(0.061, 12);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0.025, 12);
  });

  it("the new try at 300 leaves no English outside the kept terms, in all three endings", () => {
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const base = { cfg, rule, budget: 300, trainSeeds: [1, 180] as [number, number], testSeeds: IMPROVED3_TEST, instances: 350, rescuable: 40, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(Improved3PlanView))];
    for (const [selOnly, priorOnly] of [[18, 2], [9, 4], [2, 3]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(Improved3Result, { report: { ...base, selOnly, priorOnly }, prediction })));
    expect(texts[0]).toContain("还剩 2.5%");
    expect(texts[1]).toContain("第 1 次尝试通过");
    expect(texts[3]).toContain("第 1 次尝试按其规则不通过");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(Improved3Result, { report: { ...base, selOnly: 18, priorOnly: 2 }, prediction: "clear" }));
    expect(html).toContain('data-select-improved3-verdict="clear"');
    expect(html).toContain('data-only="18/2"');
    expect(html).toContain('data-p="0.0004"');
  });

  it("try 2 at 350 is 400 seeds at α = 2.5% from the improved curve's 350 row, spends the rest, and its views leave no English outside the kept terms", () => {
    const f = improved4Plan();
    expect([f.n, f.alpha, f.start, f.last, f.pilot.rescued, f.pilot.lost]).toEqual([400, 0.025, IMPROVED4_TEST[0], IMPROVED4_TEST[1], 57, 11]);
    expect(f.share).toBeCloseTo(61 / 76, 12);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0, 12);
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const base = { cfg, rule, budget: 350, trainSeeds: [1, 180] as [number, number], testSeeds: IMPROVED4_TEST, instances: 400, rescuable: 40, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(Improved4PlanView))];
    for (const [selOnly, priorOnly] of [[18, 2], [9, 4], [2, 3]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(Improved4Result, { report: { ...base, selOnly, priorOnly }, prediction })));
    expect(texts[1]).toContain("第 2 次尝试通过");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(Improved4Result, { report: { ...base, selOnly: 18, priorOnly: 2 }, prediction: "clear" }));
    expect(html).toContain('data-select-improved4-verdict="clear"');
    // even shares (2.5%, 2.5%): weighted Holm is plain Holm, and the tie gives both 2 × p
    expect(html).toContain('data-holm="0.0008|0.0008"');
  });

  it("the look inside the h_FF = 7 cell: bands add up, the counts follow the curve's rule, and no English outside the kept terms", () => {
    const rule = { feature: "ff" as const, threshold: 5.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    // three towers: the rule fast and the prior slow (a rescue until 300, a tie from 325), the rule failing and the prior slow (a loss from 325), and the prior failing
    const rows = [
      { seed: 1, rule: "gc" as const, prior: "ff" as const, workRule: 40, workPrior: 300 },
      { seed: 2, rule: "gc" as const, prior: "ff" as const, workRule: null, workPrior: 320 },
      { seed: 3, rule: "gc" as const, prior: "ff" as const, workRule: 100, workPrior: null },
    ];
    const report = { cfg, rule, ff: 7, budgets: [250, 300, 325, 350, 375], testSeeds: [6313, 7312] as [number, number], instances: 1000, inCell: 20, priorPicks: { gc: 17, ff: 3, lmcut: 0 }, rows };
    const b = cellBands(rows);
    expect(b.grid).toEqual([[0, 1, 1], [0, 0, 0], [0, 1, 0]]);
    expect(b.prior).toEqual([0, 2, 1]);
    expect([cellBand(0.6), cellBand(0.15), cellBand(0.05)]).toEqual(["most", "some", "rare"]);
    const texts = (["most", "some", "rare"] as const).map((prediction) => visible(createElement(CellLookView, { report, prediction })));
    expect(texts[1]).toContain("探索性观察");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(CellLookView, { report, prediction: "some" }));
    expect(html).toContain('data-outcome="some"');
    expect(html).toContain('data-cell-counts="2/0|2/0|1/1|1/1|1/1"');
    expect(html).toContain('data-picks="17/3/0"');
  });

  it("the findings' table of pre-registered tests: seventeen rows, fourteen passing their own α, thirteen surviving Holm, and in Chinese", () => {
    const html = renderToStaticMarkup(createElement(PreregTable, { go: () => undefined }));
    expect(html).toContain('data-findings-prereg="17|14|13"');
    expect([...html.matchAll(/data-prereg-row="([^"]+)" data-own="([^"]+)" data-holm="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}`)).toEqual([
      "prereg:fail:fail",
      "powered:pass:fail",
      "replication:fail:fail",
      "fifth:pass:pass",
      "try2:pass:pass",
      "try3:pass:pass",
      "improved:pass:pass",
      "improved2:fail:fail",
      "improved3:pass:pass",
      "improved4:pass:pass",
      "threeway:pass:pass",
      "threeway2:pass:pass",
      "threeway325:pass:pass",
      "size450:pass:pass",
      "size10:pass:pass",
      "lowtail7:pass:pass",
      "domains:pass:pass",
    ]);
    expect(html).toContain('data-within="14"');
    const text = visible(createElement(PreregTable, { go: () => undefined }));
    expect(text).toContain("3 次中的第 2 次（selection rule）");
    expect(leftovers(text, ALLOWED)).toEqual([]);
    // the Markdown in both languages: one row per test, and in Chinese no English outside the kept terms
    const en = preregMarkdown();
    expect(en.startsWith("# Pre-registered tests")).toBe(true);
    expect(en.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Test"))).toHaveLength(17);
    expect(en).toContain('| improved rule at 300 | "improved rule" 2 of 2 | 2.5% | 11 | 3 | 0.0574 | fails | 0.0574 |');
    expect(en).toContain("14 pass their own rule; 14 pass within their sequence; 13 survive Holm over all tests.");
    // the three-way rule's two tries: weighted Holm doubles the smaller p (weight 1/2); once it is rejected, try 2 keeps its own p
    expect(en).toContain(`| three-way rule vs improved, at 350 | "three-way rule" 1 of 2 | 2.5% | 30 | 6 | < 0.0001 | passes | ${(2 * signTestP(30, 6)).toFixed(4)} |`);
    expect(en).toContain(`| three-way rule vs improved, at 375 | "three-way rule" 2 of 2 | 2.5% | 19 | 3 | ${signTestP(19, 3).toFixed(4)} | passes | ${signTestP(19, 3).toFixed(4)} |`);
    const zh = preregMarkdown((_en, z) => z);
    expect(zh).toContain("| 检验 | 序列 · 尝试 | α | 挽救 | 损失 | p | 自身规则 | 序列内 | Holm，全部检验 |");
    expect(leftovers(zh, ALLOWED)).toEqual([]);
  });

  it("the three-way rule's plan: a pilot of 14 against 3 from both curves' h_FF = 7 cells at 350, 6,050 seeds at 2.5%, and its views in Chinese", () => {
    const f = threeWayPlan();
    expect([f.pilot.rescued, f.pilot.lost, f.cost250.rescued, f.cost250.lost, f.seeds]).toEqual([14, 3, 3, 9, 2000]);
    expect([f.n, f.alpha, f.start, f.last]).toEqual([6050, 0.025, THREEWAY_TEST[0], THREEWAY_TEST[1]]);
    expect(f.share).toBeCloseTo(18 / 25, 12);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    expect(f.left).toBeCloseTo(0.025, 12);
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const base = { cfg, rule, defer: [7], budget: 350, testSeeds: THREEWAY_TEST, instances: 6050, differ: 98, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(ThreeWayPlanView))];
    for (const [threeOnly, improvedOnly] of [[30, 6], [9, 5], [2, 3]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(ThreeWayResult, { report: { ...base, threeOnly, improvedOnly }, prediction })));
    expect(texts[1]).toContain("第 1 次尝试通过");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(ThreeWayResult, { report: { ...base, threeOnly: 30, improvedOnly: 6 }, prediction: "clear" }));
    expect(html).toContain('data-select-threeway-verdict="clear"');
    expect(html).toContain('data-only="30/6"');
  });

  it("try 2 of the three-way rule: a pilot of 15 against 2 from the cells at 375, 4,300 seeds for the sequence's last 2.5%, and its views in Chinese", () => {
    const f = threeWayPlan(2);
    expect([f.budget, f.pilot.rescued, f.pilot.lost, f.n, f.alpha, f.start, f.last, f.left]).toEqual([375, 15, 2, 4300, 0.025, THREEWAY2_TEST[0], THREEWAY2_TEST[1], 0]);
    expect(f.share).toBeCloseTo(19 / 25, 12);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const base = { cfg, rule, defer: [7], budget: 375, testSeeds: THREEWAY2_TEST, instances: 4300, differ: 68, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(ThreeWayPlanView, { which: 2 }))];
    for (const [threeOnly, improvedOnly] of [[19, 3], [9, 5], [2, 3]]) for (const prediction of ["clear", "reversed"] as const) texts.push(visible(createElement(ThreeWayResult, { report: { ...base, threeOnly, improvedOnly }, prediction, which: 2 })));
    expect(texts[0]).toContain("第 1 次尝试在 350 下通过（30 对 6）");
    expect(texts[1]).toContain("第 2 次尝试通过");
    expect(texts[1]).toContain("这个序列已用完");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(ThreeWayPlanView, { which: 2 }));
    expect(html).toMatch(/data-select-threeway-plan="4300\|0\.025\|17643\|21942\|80\.4"/);
    expect(html).toContain('data-pilot="15/2"');
  });

  it("the three-way rule at 325: a one-try plan sized from the budget-aware estimate (11 against 3), 8,950 seeds at 5%, and its views in Chinese", () => {
    const f = threeWayPlan(3);
    expect([f.budget, f.pilot.rescued, f.pilot.lost, f.seeds, f.n, f.alpha, f.start, f.last, f.left]).toEqual([325, 11, 3, 2000, 8950, 0.05, THREEWAY325_TEST[0], THREEWAY325_TEST[1], 0]);
    expect(f.share).toBeCloseTo(15 / 22, 12);
    expect(f.power).toBeGreaterThanOrEqual(0.8);
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const base = { cfg, rule, defer: [7], budget: 325, testSeeds: THREEWAY325_TEST, instances: 8950, differ: 141, outcomes: [] as (1 | -1 | 0)[] };
    const texts = [visible(createElement(ThreeWay325PlanView))];
    for (const [threeOnly, improvedOnly] of [[31, 12], [20, 14], [5, 9]]) for (const prediction of ["clear", "direction"] as const) texts.push(visible(createElement(ThreeWayResult, { report: { ...base, threeOnly, improvedOnly }, prediction, which: 3 })));
    expect(texts[1]).toContain("325 下的检验通过");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(ThreeWay325PlanView));
    expect(html).toMatch(/data-select-threeway-plan="8950\|0\.05\|23943\|32892\|80"/);
    expect(html).toContain('data-pilot="11/3"');
  });

  it("the 9-block look: deferring at h_FF = 7 helps from 350 up, its verdicts, and its view in Chinese", () => {
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 9, balls: 7, locations: 8, trucks: 2, packages: 5 };
    const report = { cfg, rule, defer: [7], testSeeds: SIZE_LOOK_TEST, instances: 1000, deferTowers: 69, differ: 46, ffCounts: [], rows: SIZE_LOOK_ROWS, byFF: [] };
    expect(sizeOutcome(SIZE_LOOK_ROWS)).toBe("larger");
    expect(sizeOutcome(SIZE_LOOK_ROWS.map((r) => ({ ...r, threeOnly: 0 })))).toBe("never");
    expect(sizeOutcome(SIZE_LOOK_ROWS.map((r) => ({ ...r, threeOnly: r.ruleOnly + 1 })))).toBe("every");
    expect(sizeOutcome(SIZE_LOOK_ROWS.map((r, i) => ({ ...r, threeOnly: i % 2 ? 0 : 30 })))).toBe("mixed");
    const html = renderToStaticMarkup(createElement(SizeLookView, { report, prediction: "larger" }));
    expect(html).toContain('data-select-size-verdict="larger"');
    expect(html).toContain('data-rule="ff|6.5|ff|gc"');
    expect(html).toContain('data-counts="12/1|127/38"');
    const texts = (["larger", "never"] as const).map((prediction) => visible(createElement(SizeLookView, { report, prediction })));
    expect(texts[0]).toContain("从 350 起会赢");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
  });

  it("other sizes and the next test: 7 blocks never, 9 and 10 from some budget up; the two cheapest questions are tested; in Chinese", () => {
    expect(sizesAcross().map((z) => `${z.blocks}:${sizeOutcome(z.rows)}`)).toEqual(["7:never", "9:larger", "10:larger"]);
    const c = nextTestCandidates();
    expect(c.map((x) => [x.id, x.n])).toEqual([["lowtail-300", 1450], ["size10-500", 2200], ["size10-450", 2750], ["lowtail-500", 5450], ["defer8-500", 7950], ["defer8-450", 11150], ["size7-250", null]]);
    expect([c[0].tested, c[1].tested]).toEqual([{ won: 15, lost: 3, pass: true }, { won: 25, lost: 6, pass: true }]);
    expect(c[1].net).toBeCloseTo(1000 * 0.018 * (2 * (19 / 26) - 1), 10);
    const texts = [visible(createElement(SizesComparedView)), visible(createElement(NextTestView))];
    expect(texts[1]).toContain("已检验：25 / 6，通过");
    expect(texts[1]).toContain("已检验：15 / 3，通过");
    expect(texts[1]).toContain("2,750");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF", "gap", "gc"]))).filter((l) => l.length)).toEqual([]);
    expect(renderToStaticMarkup(createElement(NextTestView))).toContain('data-next-tests="lowtail-300:tested|size10-500:tested|size10-450:2750|lowtail-500:5450|defer8-500:7950|defer8-450:11150|size7-250:—"');
    // the look's view names a gap rule, rounds its threshold, and uses the generic split caption
    const report = { cfg: { domain: "blocks" as const, blocks: 10, balls: 7, locations: 8, trucks: 2, packages: 5 }, rule: SIZE10_META.rule, defer: [7], testSeeds: [37293, 38292] as [number, number], instances: 1000, deferTowers: 39, differ: 27, ffCounts: [], rows: SIZE10_ROWS, byFF: SIZE10_BYFF.map((b) => ({ budget: b.budget, cells: b.cells.map(([ff, rescued, lost]) => ({ ff, rescued, lost })) })) };
    const v = visible(createElement(SizeLookView, { report, prediction: "larger" }));
    expect(v).toContain("差距 (gap) ≤ 0.845 → gc");
    expect(leftovers(v, new Set([...ALLOWED, "h_FF", "gap", "gc", "LM-cut"]))).toEqual([]);
  });

  it("where h_FF = 7 sits in each size, the 7-block low-end pilot, and the 10-block test's plan and result, in Chinese", () => {
    expect(ffPosition().map((r) => [r.blocks, r.total, round(100 * r.below, 1), round(100 * r.at, 1)])).toEqual([[7, 1000, 33.3, 18.9], [8, 1000, 18.6, 13.3], [9, 1000, 8.8, 6.9], [10, 1000, 4.4, 3.9]]);
    expect(sizeOutcome(LOWTAIL_ROWS)).toBe("every");
    const f = sizeTestPlan(10);
    expect([f.pilot.rescued, f.pilot.lost, f.n, f.alpha, f.start, f.last, f.seq.name]).toEqual([15, 3, 2200, 0.05, 39293, 41492, "three-way rule on 10 blocks"]);
    const cfg = { domain: "blocks" as const, blocks: 10, balls: 7, locations: 8, trucks: 2, packages: 5 };
    const mk = (threeOnly: number, ruleOnly: number) => ({ cfg, rule: SIZE10_META.rule, defer: [7], testSeeds: [39293, 41492] as [number, number], instances: 2200, deferTowers: 97, differ: 65, ffCounts: [], byFF: [], rows: [{ budget: 500, threeOnly, ruleOnly, vsPrior: { rescued: 277, lost: 119 } }] });
    const texts = [visible(createElement(FFPositionView)), visible(createElement(SizeTestPlanView, { blocks: 10 })), visible(createElement(LowTailView, { ...LOWTAIL_META, rows: LOWTAIL_ROWS })), visible(createElement(LowTailView, { ...LOWTAIL_META, rows: LOWTAIL_ROWS, prediction: "never" }))];
    for (const [a, b] of [[25, 6], [9, 6], [3, 8]]) texts.push(visible(createElement(SizeTestResult, { report: mk(a, b), prediction: "clear" })));
    expect(texts[4]).toContain("通过：");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(SizeTestResult, { report: mk(25, 6), prediction: "clear" }));
    expect(html).toContain('data-select-size-test-verdict="clear"');
    expect(html).toContain('data-only="25/6"');
    expect(renderToStaticMarkup(createElement(SizeTestPlanView, { blocks: 10 }))).toContain('data-pilot="15/3"');
    expect(renderToStaticMarkup(createElement(LowTailView, { ...LOWTAIL_META, rows: LOWTAIL_ROWS }))).toContain('data-lowtail-counts="19/6|17/2|16/2|13/2|9/1|8/1"');
  });

  it("the 7-block low-end test's plan and result, and the bottom-fifth look, in Chinese", () => {
    const f = sizeTestPlan(7);
    expect([f.pilot.rescued, f.pilot.lost, f.n, f.alpha, f.start, f.last, f.seq.name, f.budget]).toEqual([17, 2, 1450, 0.05, 42493, 43942, "low-end rule on 7 blocks", 300]);
    expect(f.raw).toBeLessThan(f.n);
    expect(f.defer).toEqual([1, 2, 3, 4, 5, 6]);
    const cfg = { domain: "blocks" as const, blocks: 7, balls: 7, locations: 8, trucks: 2, packages: 5 };
    const mk = (threeOnly: number, ruleOnly: number) => ({ cfg, rule: SIZE7_META.rule, defer: [1, 2, 3, 4, 5, 6], testSeeds: [42493, 43942] as [number, number], instances: 1450, deferTowers: 495, differ: 180, ffCounts: [], byFF: [], rows: [{ budget: 300, threeOnly, ruleOnly, vsPrior: { rescued: 14, lost: 17 } }] });
    const texts = [visible(createElement(SizeTestPlanView, { blocks: 7 })), visible(createElement(BottomShareView, { looks: BOTTOM_LOOK_ROWS }))];
    for (const [a, b] of [[15, 3], [6, 5], [2, 8]]) texts.push(visible(createElement(SizeTestResult, { report: mk(a, b), prediction: "clear" })));
    for (const l of BOTTOM_LOOK_ROWS) texts.push(visible(createElement(BottomShareView, { looks: [l], prediction: "loses" })));
    expect(texts[0]).toContain("低端预实验中 300 一行");
    expect(texts[2]).toContain("只有低端规则的选择能解出 15 座");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(SizeTestResult, { report: mk(15, 3), prediction: "clear" }));
    expect(html).toContain('data-select-size-test-verdict="clear"');
    expect(html).toContain('data-only="15/3"');
    expect(renderToStaticMarkup(createElement(SizeTestPlanView, { blocks: 7 }))).toContain('data-pilot="17/2"');
    // the size-free rule: wins only on 10 blocks, ties on 7, loses on 8 and 9; the tested sets do better on three sizes
    expect(BOTTOM_LOOK_ROWS.map((l) => bottomOutcome(l.sets[0]))).toEqual(["even", "loses", "loses", "wins"]);
    expect([ffSetLabel([1, 3, 4, 5, 6]), ffSetLabel([7]), ffSetLabel([1, 2, 4])]).toEqual(["1, 3–6", "7", "1–2, 4"]);
    const all = renderToStaticMarkup(createElement(BottomShareView, { looks: BOTTOM_LOOK_ROWS }));
    expect(all).toContain('data-bottom-share="7:0/0|8:0/26|9:9/12|10:21/6"');
    expect(all).toContain('data-bottom-sets="7:1–4|8:1, 3–6|9:3–7|10:4–8"');
    expect(all).toContain('data-bottom-verdict="1|1|2"');
    expect(visible(createElement(BottomShareView, { looks: BOTTOM_LOOK_ROWS }))).toContain("在 4 个尺寸中的 3 个上更好");
    expect(renderToStaticMarkup(createElement(BottomShareView, { looks: [BOTTOM_LOOK_ROWS[3]], prediction: "wins" }))).toContain('data-bottom-verdict="wins"');
  });

  it("the low-end pilot split by h_FF, the narrowing decision, and the fitted-set look, in Chinese", () => {
    const n = lowTailNarrowing();
    expect([n.budget, n.top, n.topRow, n.wins, n.losses, n.total, n.worth]).toEqual([300, 6, [13, 2], 4, 0, 17, false]);
    const html = renderToStaticMarkup(createElement(LowTailSplitView));
    expect(html).toContain('data-lowtail-split="1:0/0|2:0/0|3:1/0|4:0/0|5:3/0|6:13/2"');
    expect(html).toContain('data-narrow="4|0|no"');
    const all = renderToStaticMarkup(createElement(BottomShareView, { looks: FITTED_LOOK_ROWS, kind: "fitted" }));
    expect(all).toContain('data-defer-kind="fitted"');
    expect(all).toContain('data-bottom-share="7:1/0|8:1/1|9:0/0|10:7/3"');
    expect(all).toContain('data-bottom-sets="7:7|8:9|9:|10:6–8"');
    const texts = [visible(createElement(LowTailSplitView)), visible(createElement(BottomShareView, { looks: FITTED_LOOK_ROWS, kind: "fitted" }))];
    for (const l of FITTED_LOOK_ROWS) texts.push(visible(createElement(BottomShareView, { looks: [l], kind: "fitted", prediction: "wins" })));
    expect(texts[0]).toContain("不值得做预实验");
    expect(texts[1]).toContain("在 4 个尺寸中的 3 个上更好");
    expect(texts[4]).toContain("拟合的集合（这里为空）");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
  });

  it("the fitted set as the training set grows, and the summary of the size results, in Chinese", () => {
    expect(growthOutcome(GROWTH_ROWS)).toBe("never");
    expect(ruleLabel(GROWTH_ROWS[1].rule).en).toBe("always gc");
    expect(ruleLabel(GROWTH_ROWS[0].rule).en).toBe("gap ≤ 0.845 → gc / ff");
    const html = renderToStaticMarkup(createElement(GrowthView, { rows: GROWTH_ROWS }));
    expect(html).toContain('data-growth="180:6–8|500:4–5, 7–8|1000:6–8, 10"');
    expect(html).toContain('data-growth-verdict="never"');
    expect(html).toContain('data-growth-300="2/6|3/4|2/13"');
    expect(html.match(/data-growth-row=/g)).toHaveLength(6);
    const rows = sizeSummary();
    expect(rows.map((r) => r.blocks)).toEqual([7, 8, 9, 10]);
    expect(rows.every((r) => r.tests.every((x) => x.pass))).toBe(true);
    const sum = renderToStaticMarkup(createElement(SizesSummaryView));
    expect(sum).toContain('data-sizes-summary="7:15/3|8:31/12,30/6,19/3|9:33/6|10:25/6"');
    expect(sum).toContain('data-summary-worse="3|3"');
    const texts = [visible(createElement(GrowthView, { rows: GROWTH_ROWS })), visible(createElement(GrowthView, { rows: GROWTH_ROWS, prediction: "later" })), visible(createElement(SizesSummaryView))];
    expect(texts[0]).toContain("每个拟合的集合都输给规则");
    expect(texts[0]).toContain("总是 gc");
    expect(texts[1]).toContain("与你的预测不同");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
  });

  it("the growth look with the rule held fixed, and the seed ledger, in Chinese", () => {
    expect(growthOutcome(FIXED_RULE_ROWS)).toBe("mixed");
    const html = renderToStaticMarkup(createElement(GrowthView, { rows: FIXED_RULE_ROWS }));
    expect(html).toContain('data-growth="180:6–8|500:4, 7–8|1000:4–7"');
    expect(html).toContain('data-growth-300="6/5|3/5|7/4"');
    const led = renderToStaticMarkup(createElement(SeedLedgerView));
    expect(led).toContain('data-seed-ledger="33|0"');
    expect(led).toContain('data-ledger-totals="7:180/3000/1450|8:180/7000/26712|9:180/3000/2400|10:1000/6000/2200"');
    expect(led.match(/data-ledger-row=/g)).toHaveLength(33);
    expect(led).toContain('data-ledger-verdict="fresh"');
    const texts = [visible(createElement(GrowthView, { rows: FIXED_RULE_ROWS })), visible(createElement(GrowthView, { rows: FIXED_RULE_ROWS, prediction: "mixed" })), visible(createElement(SeedLedgerView))];
    expect(texts[0]).toContain("所以只有集合在变");
    expect(texts[0]).toContain("没有稳定的趋势");
    expect(texts[0]).toContain("+8、+4、+10");
    expect(texts[1]).toContain("与你的预测一致");
    expect(texts[2]).toContain("没有任何计划检验重复使用");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
  });

  it("the planned tests in seed order with the runs test, and the fixed-rule split by h_FF, in Chinese", () => {
    expect(orderOutcome(RUNS_ROWS)).toBe("none");
    const html = renderToStaticMarkup(createElement(RunsView, { rows: RUNS_ROWS }));
    expect(html).toContain('data-runs="threeway:12|threeway2:7|threeway325:21|size450:11|size10:13|lowtail7:7"');
    expect(html).toContain('data-runs-verdict="none"');
    const s = lowEndSplit();
    expect([s.budget, s.won, s.lost, s.n, s.largest, s.worth]).toEqual([500, 5, 2, 14600, 8950, false]);
    const split = renderToStaticMarkup(createElement(LowEndSplitView));
    expect(split).toContain('data-lowend-split="4:0/1|5:1/0|6:4/1|7:7/0"');
    expect(split).toContain('data-lowend-n="14600|no"');
    const texts = [visible(createElement(RunsView, { rows: RUNS_ROWS })), visible(createElement(RunsView, { rows: RUNS_ROWS, prediction: "streaks" })), visible(createElement(LowEndSplitView))];
    expect(texts[0]).toContain("最小的单侧 p 为 0.6");
    expect(texts[1]).toContain("与你的预测不同");
    expect(texts[2]).toContain("不值得做");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
  });

  it("six windows of fresh towers, one window alone, and the walkthrough page's contents, in Chinese", () => {
    const html = renderToStaticMarkup(createElement(WindowSpreadView, { rows: WINDOW_ROWS }));
    expect(html).toContain('data-windows-pooled="19/19,28/10,36/8|36/65,61/53,75/38"');
    expect(html).toContain('data-windows="45943:3/1|46443:2/4|46943:3/0|47443:7/4|47943:1/8|48443:3/2"');
    expect(windowSpread(WINDOW_ROWS, "own")[0]).toMatchObject({ min: -7, max: 3, losing: 2 });
    expect(windowOutcome(WINDOW_ROWS[4])).toBe("lose");
    const texts = [visible(createElement(WindowSpreadView, { rows: WINDOW_ROWS })), visible(createElement(WindowSpreadView, { rows: [WINDOW_ROWS[4]], prediction: "lose" })), visible(createElement(StudyPage))];
    expect(texts[0]).toContain("合计为 19/19");
    expect(texts[1]).toContain("与你的预测一致");
    expect(texts[2]).toContain("目录");
    expect(texts.slice(0, 2).map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
  });

  it("the glossary and the walkthrough sections the Exam Lab filters by", () => {
    const html = renderToStaticMarkup(createElement(StudyPage));
    expect(html).toContain(`data-study-glossary="${GLOSSARY.length}"`);
    expect(GLOSSARY).toHaveLength(9);
    for (const g of GLOSSARY) for (const a of g.used) expect(html).toContain(`id="${a}"`);
    // every section a question quotes has a label, and decision labels match the page's titles in both languages
    const decisions = studyDecisions();
    for (const a of new Set(Object.values(METHOD_SOURCES))) expect(SECTION_LABEL[a]).toBeDefined();
    for (const [a, label] of Object.entries(SECTION_LABEL)) {
      const m = /^decision-(\d+)$/.exec(a);
      if (m) expect(label).toEqual({ en: `${m[1]}. ${decisions[Number(m[1]) - 1].title.en}`, zh: `${m[1]}. ${decisions[Number(m[1]) - 1].title.zh}` });
      expect(html).toContain(`id="${a}"`);
    }
    const zh = visible(createElement(StudyPage));
    expect(zh).toContain("这里用到的统计方法");
    expect(zh).toContain("用于");
    const en = studyMarkdown();
    expect(en).toContain("- [Statistics used here](#glossary)");
    expect(en).toContain("- **Exact sign test**: Counts only the towers where exactly one of two choices succeeded.");
  });

  it("practice links on the walkthrough page, and the glossary on the one-page summary", () => {
    const html = renderToStaticMarkup(createElement(StudyPage));
    const linked = [...html.matchAll(/data-study-practice="([^"]+)"/g)].map((m) => m[1]);
    expect([...linked].sort()).toEqual([...new Set(Object.values(METHOD_SOURCES))].sort());
    expect(linked).toHaveLength(22);
    // each link comes after the anchor of the section it practises
    for (const a of linked) expect(html.indexOf(`id="${a}"`)).toBeLessThan(html.indexOf(`data-study-practice="${a}"`));
    expect(html).toContain(`href="${practiceHref("windows").replace(/&/g, "&amp;")}"`);
    expect(sectionQuestions("windows")).toEqual(["meta-reasoning-32", "meta-reasoning-33"]);
    expect(visible(createElement(StudyPage))).toContain("练习这一节（2 道题）");
    expect(html).toContain('data-study-practice-score="0/0/2"');
    // the score beside a link reads the latest answers in saved progress
    const rec = (ok: boolean) => ({ attempts: 1, correct: ok ? 1 : 0, lastCorrect: ok, confidence: 2, box: 1, due: 0 });
    const records = { "meta-reasoning-32": rec(true), "meta-reasoning-33": rec(false) };
    expect(renderToStaticMarkup(createElement(PracticeLinkView, { section: "windows", records }))).toContain('data-study-practice-score="1/2/2"');
    expect(visible(createElement(PracticeLinkView, { section: "windows", records }))).toContain("你最近的作答：2 道中答对 1 道");
    expect(sectionScore("windows", { "meta-reasoning-33": { lastCorrect: true } })).toEqual({ n: 2, tried: 1, right: 1 });
    expect(leftovers(visible(createElement(PracticeLinkView, { section: "windows", records })), new Set(ALLOWED))).toEqual([]);
    const page = renderToStaticMarkup(createElement(StudySummaryPage));
    expect(page).toContain(`data-summary-glossary="${GLOSSARY.length}"`);
    expect(page.match(/data-summary-term=/g)).toHaveLength(GLOSSARY.length);
    for (const g of GLOSSARY) expect(page).toContain(`href="/meta-reasoning/study#term-${g.id}"`);
    expect(summaryMarkdown()).toContain("## Statistics used here\n\n- **Exact sign test**: ");
    expect(summaryMarkdown((_, z) => z)).toContain("## 这里用到的统计方法");
  });

  it("the link to the study questions missed at their latest answers", () => {
    const rec = (ok: boolean) => ({ attempts: 1, correct: ok ? 1 : 0, lastCorrect: ok, confidence: 2, box: 1, due: 0 });
    // a methods question not from the study does not count
    const records = { "meta-reasoning-1": rec(false), "meta-reasoning-32": rec(false), "meta-reasoning-33": rec(true), "meta-reasoning-41": rec(false) };
    expect(missedStudyQuestions(records)).toEqual(["meta-reasoning-32", "meta-reasoning-41"]);
    const html = renderToStaticMarkup(createElement(ReviewMissedView, { records }));
    expect(html).toContain('data-study-missed="2"');
    expect(html).toContain('href="/exam?topic=meta-reasoning&amp;section=missed"');
    expect(visible(createElement(ReviewMissedView, { records }))).toContain("复习你答错的 2 道研究题");
    expect(renderToStaticMarkup(createElement(ReviewMissedView, { records: {} }))).not.toContain("<a ");
    expect(visible(createElement(ReviewMissedView, { records: {} }))).toContain("没有答错的研究题");
    expect(renderToStaticMarkup(createElement(StudyPage))).toContain('data-study-missed="0"');
    for (const r of [records, {}]) expect(leftovers(visible(createElement(ReviewMissedView, { records: r })), new Set(ALLOWED))).toEqual([]);
  });

  it("bounds under three patterns of gaps, and the one-page summary in Markdown, in both languages", () => {
    const pb = PATTERN_BOUNDS;
    expect(plannedPatternBounds(RUNS_ROWS, "split")).toEqual([PATTERN_BOUNDS[0]]);
    const html = renderToStaticMarkup(createElement(PatternBoundsView, { rows: RUNS_ROWS, bounds: pb }));
    expect(html).toContain('data-pattern-bounds="split:0.14|oneOff:0.26|trend:0.24"');
    expect(html).toContain("7 块低端，300");
    expect(html).toContain("（18 座）");
    expect(patternBand(0.26)).toBe("large");
    expect(patternBand(0.14)).toBe("mid");
    expect(renderToStaticMarkup(createElement(PatternBoundsView, { rows: RUNS_ROWS, bounds: [pb[2]], prediction: "large" }))).toContain("与你的预测一致");
    const keep = new Set([...ALLOWED, "h_FF"]);
    expect(leftovers(visible(createElement(PatternBoundsView, { rows: RUNS_ROWS, bounds: pb })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(PatternBoundsView, { rows: RUNS_ROWS, bounds: [pb[1]], prediction: "mid" })), keep)).toEqual([]);
    const en = summaryMarkdown();
    expect(en).toContain("# The selection study on one page");
    expect(en.match(/^\| .* \| .* \| .* \| .* \| .* \|$/gm)!.length).toBe(18);
    expect(en).toContain("14 of 17 passed their own rule; together they spent 55% of α, and with Holm's correction over all 16, 12 still pass.");
    expect(en).toContain("three-and-three gaps ruled out from 0.14");
    const zh = summaryMarkdown((_, z) => z);
    expect(zh).toContain("# 一页纸看选择研究");
    expect(leftovers(zh, new Set([...ALLOWED, "h_FF", "Holm"]))).toEqual([]);
  });

  it("the gap bound and the one-page summary, in Chinese", () => {
    const g = plannedGapBound(RUNS_ROWS);
    expect(boundBand(g)).toBe("mid");
    const html = renderToStaticMarkup(createElement(GapBoundView, { bound: g }));
    expect(html).toContain('data-gap-bound="0.14|317,297,278,230,181,130,88,45,21,10,3,0"');
    expect(renderToStaticMarkup(createElement(GapBoundView, { bound: g, prediction: "small" }))).toContain("与你的预测不同");
    const s = studySummary();
    expect([s.planned.length, s.passed, round(100 * s.spent, 2), s.holmPass, s.records, s.ledger, s.clashes, s.bound]).toEqual([17, 14, 55, 12, 16, 33, 0, 0.14]);
    const page = renderToStaticMarkup(createElement(StudySummaryPage));
    expect(page).toContain('data-study-summary="17|14|33|0"');
    expect(page).toContain('data-summary-checks="0.6|0.69|0.14"');
    expect(page.match(/data-summary-row=/g)).toHaveLength(17);
    // the kicker's section numeral, as on every module page
    const keep = new Set([...ALLOWED, "h_FF", "Holm", "IV"]);
    expect(leftovers(visible(createElement(StudySummaryPage)), keep)).toEqual([]);
    expect(leftovers(visible(createElement(GapBoundView, { bound: g, prediction: "mid" })), keep)).toEqual([]);
    expect(renderToStaticMarkup(createElement(StudyPage))).toContain('href="/meta-reasoning/study/summary"');
  });

  it("the agreement check's power, and the question links to the walkthrough sections", () => {
    const rows = agreePowerRows(RUNS_ROWS, AGREE_POWER_DETECTED);
    const sizes = agreeInputs(RUNS_ROWS).sizes;
    const html = renderToStaticMarkup(createElement(AgreePowerView, { rows, sizes }));
    expect(html).toContain('data-agree-power="0:45/1000|0.1:193/1000|0.2:736/1000|0.3:996/1000"');
    const one = renderToStaticMarkup(createElement(AgreePowerView, { rows: [rows[1]], sizes, prediction: "low" }));
    expect(one).toContain("与你的预测一致");
    expect(powerBand(0.193)).toBe("low");
    expect(powerBand(0.736)).toBe("mid");
    expect(powerBand(0.996)).toBe("high");
    const keep = new Set([...ALLOWED, "h_FF"]);
    expect(leftovers(visible(createElement(AgreePowerView, { rows, sizes })), keep)).toEqual([]);
    expect(leftovers(visible(createElement(AgreePowerView, { rows: [rows[2]], sizes, prediction: "high" })), keep)).toEqual([]);
    // every linked question exists, and every anchor it points to is on the walkthrough page
    const page = renderToStaticMarkup(createElement(StudyPage));
    for (const [qid, anchor] of Object.entries(METHOD_SOURCES)) {
      expect(QUESTIONS.some((q) => q.id === qid)).toBe(true);
      expect(page).toContain(`id="${anchor}"`);
    }
    expect(methodSourceHref("meta-reasoning-34")).toBe("/meta-reasoning/study#hetero");
    expect(methodSourceHref("meta-reasoning-1")).toBeNull();
  });

  it("homogeneity across the windows and across the planned tests, and the panel's check, in Chinese", () => {
    const wh = windowHeterogeneity(WINDOW_ROWS);
    expect(wh.map((x) => round(x.pExact, 2))).toEqual([0.04, 0.09, 0.12, 0.07, 0.07, 0.08]);
    expect(wh.every((x) => x.holm >= 0.05)).toBe(true);
    const html = renderToStaticMarkup(createElement(WindowHeterogeneityView, { rows: WINDOW_ROWS }));
    expect(html).toContain('data-window-hetero-held="0"');
    expect(html).toContain("own300:0.04|");
    const pa = renderToStaticMarkup(createElement(PlannedAgreementView, { rows: RUNS_ROWS }));
    expect(pa).toContain('data-planned-agree="3.15|0.69"');
    expect(pa).toContain("153 / 36");
    expect(heteroCounts("fitted500", WINDOW_ROWS, RUNS_ROWS)).toEqual(WINDOW_ROWS.map((w) => w.fitted.rows[2]));
    expect(heteroCounts("planned", WINDOW_ROWS, RUNS_ROWS)).toHaveLength(6);
    const check = renderToStaticMarkup(createElement(HeteroCheckView, { id: "own300", counts: heteroCounts("own300", WINDOW_ROWS, RUNS_ROWS), prediction: "same" }));
    expect(check).toContain('data-hetero-check="own300|0.04|differ"');
    expect(check).toContain("与你的预测不同");
    const keep = new Set([...ALLOWED, "h_FF", "Holm", "Wilson", "df"]);
    for (const el of [createElement(WindowHeterogeneityView, { rows: WINDOW_ROWS }), createElement(PlannedAgreementView, { rows: RUNS_ROWS }), createElement(HeteroCheckView, { id: "planned", counts: heteroCounts("planned", WINDOW_ROWS, RUNS_ROWS), prediction: "same" })]) {
      expect(leftovers(visible(el), keep)).toEqual([]);
    }
    expect(visible(createElement(PlannedAgreementView, { rows: RUNS_ROWS }))).toContain("没有迹象表明它们之间的比例不同");
  });

  it("intervals for the pooled windows, and the ledger's print copy, in Chinese", () => {
    const html = renderToStaticMarkup(createElement(WindowIntervalsView, { rows: WINDOW_ROWS }));
    expect(html).toContain('data-window-intervals="own300:half|own400:above|own500:above|fitted300:below|fitted400:half|fitted500:above"');
    const own300 = windowIntervals(WINDOW_ROWS)[0];
    expect([own300.won, own300.lost, round(own300.lo, 2), round(own300.hi, 2)]).toEqual([19, 19, 0.35, 0.65]);
    const led = renderToStaticMarkup(createElement(SeedLedgerView));
    expect(led).toContain('data-ledger-table="screen"');
    expect(led).toContain('data-ledger-table="print"');
    expect(led.match(/data-ledger-row=/g)).toHaveLength(33);
    const zh = visible(createElement(WindowIntervalsView, { rows: WINDOW_ROWS }));
    expect(zh).toContain("只在 h_FF = 7 让步在 400 和 500 下高于 ½");
    expect(leftovers(zh, new Set([...ALLOWED, "h_FF", "Wilson"]))).toEqual([]);
  });

  it("the wider-deferral pilot: h_FF 7 and 8 against 7 alone, 10/5, 9/4, 10/4, about 11,000 seeds for a test at 450, and in Chinese", () => {
    expect(deferOutcome(DEFER_LOOK_ROWS)).toBe("wide");
    expect(deferOutcome([{ wideOnly: 3, narrowOnly: 5 }, { wideOnly: 2, narrowOnly: 2 }])).toBe("narrow");
    expect(deferOutcome([{ wideOnly: 3, narrowOnly: 5 }, { wideOnly: 4, narrowOnly: 2 }])).toBe("mixed");
    expect(DEFER_LOOK_ROWS.map((r) => deferTestSize(r).n)).toEqual([11600, 11150, 7950]);
    expect(deferTestSize(DEFER_LOOK_ROWS[1]).share).toBeCloseTo(13 / 21, 12);
    expect(DEFER_LOOK_ROWS.every((r) => deferTestSize(r).p > 0.1)).toBe(true);
    const props = { rows: DEFER_LOOK_ROWS, wide: [7, 8], narrow: [7], differ: 30, added: 103, instances: 1000 };
    const texts = [visible(createElement(DeferLookView, props))];
    for (const prediction of ["wide", "narrow", "mixed"] as const) texts.push(visible(createElement(DeferLookView, { ...props, prediction })));
    texts.push(visible(createElement(DeferLookView, { ...props, rows: [{ budget: 400, wideOnly: 2, narrowOnly: 5 }, { budget: 450, wideOnly: 6, narrowOnly: 1 }] })));
    expect(texts[1]).toContain("与你的预测一致");
    expect(texts[1]).toContain("11,150");
    expect(texts.map((x) => leftovers(x, new Set([...ALLOWED, "h_FF"]))).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(DeferLookView, { ...props, prediction: "wide" }));
    expect(html).toContain('data-select-defer-verdict="wide"');
    expect(html).toContain('data-defer-n="11600|11150|7950"');
  });

  it("the 9-block test: 2,400 seeds from the look's 12 against 1 (900 at face value), its result view, and in Chinese", () => {
    const f = sizeTestPlan();
    expect([f.pilot.rescued, f.pilot.lost, f.seeds, f.n, f.raw, f.alpha, f.start, f.last]).toEqual([12, 1, 1000, 2400, 900, 0.05, SIZE_TEST[0], SIZE_TEST[1]]);
    expect(f.share).toBeCloseTo(16 / 21, 12);
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 9, balls: 7, locations: 8, trucks: 2, packages: 5 };
    const mk = (threeOnly: number, ruleOnly: number) => ({ cfg, rule, defer: [7], testSeeds: SIZE_TEST, instances: 2400, deferTowers: 185, differ: 107, ffCounts: [], byFF: [], rows: [{ budget: 450, threeOnly, ruleOnly, vsPrior: { rescued: 274, lost: 96 } }] });
    const texts = [visible(createElement(SizeTestPlanView))];
    for (const [a, b] of [[33, 6], [12, 8], [3, 9]]) for (const prediction of ["clear", "reversed"] as const) texts.push(visible(createElement(SizeTestResult, { report: mk(a, b), prediction })));
    expect(texts[1]).toContain("通过：");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
    const html = renderToStaticMarkup(createElement(SizeTestResult, { report: mk(33, 6), prediction: "clear" }));
    expect(html).toContain('data-select-size-test-verdict="clear"');
    expect(html).toContain('data-only="33/6"');
    expect(renderToStaticMarkup(createElement(SizeTestPlanView))).toContain('data-raw="900"');
    const by = visible(createElement(SizeByFFView, { byFF: SIZE_LOOK_BYFF }));
    expect(leftovers(by, new Set([...ALLOWED, "h_FF"]))).toEqual([]);
  });

  it("the budget-aware rule's estimate: its table, the verdict on the prediction, and its view in Chinese", () => {
    const rule = { feature: "ff" as const, threshold: 6.5, below: "ff" as const, above: "gc" as const };
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const report = { cfg, rule, defer: [7], switchAbove: 300, testSeeds: AWARE_TEST, instances: 2000, rows: AWARE_ROWS };
    expect(awareOutcome(AWARE_ROWS)).toBe("more");
    expect(awareOutcome(AWARE_ROWS.map((r) => ({ ...r, vsImproved: { rescued: r.vsImproved.lost, lost: r.vsImproved.rescued } })))).toBe("fewer");
    const html = renderToStaticMarkup(createElement(AwareResult, { report, prediction: "more" }));
    expect(html).toContain('data-select-aware-verdict="more"');
    expect(html).toContain('data-above="35/7|22/57"');
    expect(html).toContain('data-counts="107/7|109/19|12/2"');
    const texts = (["more", "fewer"] as const).map((prediction) => visible(createElement(AwareResult, { report, prediction })));
    expect(texts[0]).toContain("与你的预测一致");
    expect(texts.map((x) => leftovers(x, ALLOWED)).filter((l) => l.length)).toEqual([]);
  });

  it("the study walkthrough page: ten decisions, seventeen planned tests, fourteen passing, its Markdown, and in Chinese", () => {
    const html = renderToStaticMarkup(createElement(StudyPage));
    expect(html).toContain('data-study-page="10|17|14"');
    expect(html).toContain('data-study-md="zh"');
    expect(html).toContain('data-alpha-chart="11|55"');
    expect(alphaGroups().map((g) => `${g.key}:${g.tries.map((x) => `${x.alpha}${x.pass ? "+" : "-"}`).join(",")}`)).toEqual([
      "prereg:0.05-", "powered:0.05+", "replication:0.05-",
      "selection rule:0.025+,0.0125+,0.0125+", "improved rule:0.025+,0.025-", "improved rule at 300:0.025+,0.025+",
      "three-way rule:0.025+,0.025+", "three-way rule at 325:0.05+", "three-way rule on 9 blocks:0.05+", "three-way rule on 10 blocks:0.05+", "low-end rule on 7 blocks:0.05+",
    ]);
    expect(html).toContain('data-size-byff="12|16|24|28|38|44"');
    expect(html).toContain('data-defer-counts="10/5|9/4|10/4"');
    expect(html).toContain('data-defer-towers="103|30|1000"');
    expect(html).toContain('data-sizes-compared="7:never|9:larger|10:larger"');
    expect(html).toContain('data-ff-position="7:33.3|8:18.6|9:8.8|10:4.4"');
    expect(html).toContain('data-lowtail-counts="19/6|17/2|16/2|13/2|9/1|8/1"');
    expect(html).toContain("data-study-next");
    expect(html).toContain('data-study-verdict-phone');
    expect([...html.matchAll(/data-study-decision="([^"]+)"/g)].map((m) => m[1])).toEqual(["fit", "single", "sequence1", "sequence2", "estimate", "threeway", "aware", "size", "size10", "lowtail7"]);
    expect([...html.matchAll(/data-study-row="([^"]+)" data-verdict="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`)).toEqual([
      "tuned:exploratory", "fresh:check", "prereg:fails", "powered:passes", "replication:fails", "sequential:stopped",
      "fifth:passes", "b300pilot:exploratory", "try2:passes", "v6pilot:exploratory", "try3:passes",
      "improvedpilot:exploratory", "improved1:passes", "improved300pilot:exploratory", "improved2:fails",
      "improvedest:estimate", "improved3:passes", "improved4:passes", "threeway1:passes", "threeway2:passes", "threeway325:passes", "size450:passes", "size10:passes", "lowtail7:passes",
    ]);
    const en = studyMarkdown();
    expect(en.startsWith("# How the selection study was run")).toBe(true);
    expect(en.split("\n").filter((l) => /^## \d+\. /.test(l))).toHaveLength(10);
    expect(en).toContain(`| three-way rule against the improved rule at budget 325, seeds 23943–32892, a one-try sequence (α = 5%) | 31 | 12 | ${signTestP(31, 12).toFixed(4)} | 5% | passes |`);
    expect(en).toContain("Of the 17 planned tests below, 14 passed their own rule.");
    expect(en).toContain("Losses to the prior, summed over h_FF: 250: 12 · 300: 16 · 350: 24 · 400: 28 · 450: 38 · 500: 44");
    expect(en).toContain("Deferring at h_FF 7 and 8 vs 7 alone (exploratory): 400: 10/5 · 450: 9/4 · 500: 10/4");
    expect(en).toContain("## What to test next");
    expect(en).toContain("- 10 blocks: three-way rule against the refitted rule, 500: 15/3 → tested: 25/6, passed");
    expect(en).toContain("- 7 blocks: defer at h_FF 1 to 6 instead, 300: 17/2 → tested: 15/3, passed");
    expect(en).toContain("## 10. Why not on 7 blocks, and a test of the answer");
    expect(en).toContain("10 blocks, fitted set by training seeds vs the refitted rule at 300, 400, 500 (exploratory): 180 [6–8] 2/6, 8/5, 11/3 · 500 [4–5, 7–8] 3/4, 8/5, 12/2 · 1000 [6–8, 10] 2/13, 9/15, 14/11");
    expect(en).toContain("## What the size results support");
    expect(en).toContain("10 blocks, rule held at its 180-seed fit, set by training seeds vs the rule at 300, 400, 500 (exploratory): 180 [6–8] 6/5, 11/4, 14/6 · 500 [4, 7–8] 3/5, 7/4, 10/6 · 1000 [4–7] 7/4, 10/2, 12/2");
    expect(en).toContain("## Seed ledger");
    expect(en).toContain("## Contents");
    expect(en).toContain("- [Seed ledger](#ledger)");
    expect(en).toContain('<a id="decision-1"></a>');
    expect(en).toContain("| 47943–48442 | 1/8, 6/5, 8/3 | 5/20, 12/15, 17/11 |");
    expect(en).toContain("| All | 19/19, 28/10, 36/8 | 36/65, 61/53, 75/38 |");
    expect(en).toContain("Pooled share won, with Wilson 95% intervals (estimates): h_FF 7 at 300: 0.5 (0.35–0.65)");
    expect(en).toContain("Homogeneity across the windows, exact p (Holm-adjusted): h_FF 7 at 300: 0.04 (0.24)");
    expect(en).toContain("Gaps ruled out at 95% by pattern (hardest placement): three and three: from 0.14 · one test lower than the other five: from 0.26 · a straight-line trend with tower size: from 0.24");
    expect(en).toContain("Gaps ruled out at 95% (three-and-three pattern, 1,000 sets per gap): from 0.14; smaller gaps cannot be ruled out.");
    expect(en).toContain("Power of the agreement check by true gap, seeded simulation of 1,000 sets each: 0: 45/1000 · 0.1: 193/1000 · 0.2: 736/1000 · 0.3: 996/1000");
    expect(en).toContain("Six planned tests: χ² = 3.15 on 5 df, exact p = 0.69; pooled share won 0.81 (Wilson 95% interval 0.75–0.86).");
    expect(en).toContain("Fixed-rule look by starting h_FF, deferring vs the rule at 300, 400, 500 (exploratory): 4: 0/1, 0/1, 0/1 · 5: 1/0, 1/0, 1/0 · 6: 3/1, 4/1, 4/1 · 7: 3/2, 5/0, 7/0. [4–7] vs 7 alone at 500: 5/2, a test would need about 14600 seeds.");
    expect(en).toContain("| three-way rule, 8 blocks, 325 | 31 / 12 | 21 (18.3) | 0.9 |");
    expect(en).toContain("| 45443–45942 | 10 | look or estimate | fitted set, rule held fixed |");
    expect(en).toContain("No planned test reuses a seed used earlier on the same tower size.");
    expect(en).toContain("| 10 | gap ≤ 0.845 → gc / ff | h_FF 7 | 500: 25/6 |");
    expect(en).toContain("7 blocks, deferring at one h_FF value alone vs the refitted rule at 300 (exploratory): 1: 0/0 · 2: 0/0 · 3: 1/0 · 4: 0/0 · 5: 3/0 · 6: 13/2");
    expect(en).toContain("Fitted set vs the refitted rule at 300, 400, 500 (exploratory): 7 blocks [7] 2/2, 1/0, 1/0 · 8 blocks [9] 0/5, 0/1, 1/1 · 9 blocks [—] 0/0, 0/0, 0/0 · 10 blocks [6–8] 2/13, 5/8, 7/3");
    expect(en).toContain("Bottom fifth vs the refitted rule at 300, 400, 500 (exploratory): 7 blocks 0/0, 0/0, 0/0 · 8 blocks 0/27, 0/27, 0/26 · 9 blocks 7/16, 9/13, 9/12 · 10 blocks 9/8, 13/8, 21/6");
    expect(en).toContain("## 9. Which question to test next, and its answer");
    expect(en).toContain("- 7 blocks: three-way rule against the refitted rule, 250: 3/6 → no test");
    expect(en).toContain('| "three-way rule at 325" | ✓ 5% |');
    expect(en).toContain("## An open question: other tower sizes");
    const zh = studyMarkdown((_en, z) => z);
    expect(zh.startsWith("# 选择研究是怎样进行的")).toBe(true);
    // the section anchors (<a id="…"></a>) are markup for links, not text
    expect(zh).toContain('<a id="ledger"></a>');
    expect(leftovers(zh.replace(/<a id="[a-z0-9-]+"><\/a>/g, ""), new Set([...ALLOWED, "IV"]))).toEqual([]);
    expect(html).toContain("两次都通过了，所以在 h_FF = 7 处让给先验在 350 和 375 下都有帮助。");
    const text = visible(createElement(StudyPage));
    expect(text).toContain("选择研究是怎样进行的");
    // the kicker's section numeral, as on every module page
    expect(leftovers(text, new Set([...ALLOWED, "IV"]))).toEqual([]);
  });

  it("both curves side by side: shares and intervals from the records, every interval pair overlapping, the h_FF = 7 cells, in Chinese", () => {
    const rows = curvesCompared();
    expect(rows.map((x) => x.budget)).toEqual([250, 300, 325, 350, 375]);
    expect(rows.every((x) => x.improved.share > x.rule.share)).toBe(true);
    expect(rows.every((x) => x.overlap)).toBe(true);
    expect(rows[0].rule.share).toBeCloseTo(49 / 57, 12);
    expect(rows[4].improved.share).toBeCloseTo(51 / 64, 12);
    // the h_FF = 7 cells: losses grow with the budget in both
    expect(rows.map((x) => x.ff7.rule[1])).toEqual([3, 4, 5, 5, 5]);
    expect(rows.map((x) => x.ff7.improved[1])).toEqual([3, 6, 8, 9, 10]);
    const text = visible(createElement(CurvesComparedView));
    expect(text).toContain("不是配对比较");
    expect(text).toContain("5 个预算中的 5 个");
    expect(leftovers(text, ALLOWED)).toEqual([]);
    const html = renderToStaticMarkup(createElement(CurvesComparedView));
    expect(html).toContain('data-select-curves-compared="250:0.86:0.93:1|300:0.81:0.89:1|325:0.76:0.85:1|350:0.73:0.84:1|375:0.71:0.8:1"');
    expect(html).toContain('data-ff7="9/3|3/3"');
  });

  it("the curve's trend: a change of more than 0.05 in the share from the first budget to the last", () => {
    expect(curveTrend(CURVE_ROWS)).toBe("falls");
    expect(curveTrend([{ rescued: 7, lost: 3 }, { rescued: 7, lost: 3 }])).toBe("flat");
    expect(curveTrend([{ rescued: 6, lost: 4 }, { rescued: 7, lost: 3 }])).toBe("rises");
  });

  it("the study summary is one page of Markdown with every test, the sequence's Holm, the curve and the exploratory looks apart", () => {
    const m = selectionStudyMarkdown();
    expect(m.startsWith("# The selection study")).toBe(true);
    for (const h of ["## Pre-registered tests before the planned sequence", "## The planned sequence", "## Estimation curve (not a test)", "## Exploratory looks, kept apart", "## What this supports"]) expect(m).toContain(h);
    expect(m).toContain("| 14 | 3 | 0.82 |");
    expect(m).toContain("| 85 | 32 | 0.73 |");
    expect(m).toContain("| 30 | 7 | 0.81 |");
    expect(m).toContain("| 250 | 49 | 8 | 0.86 |");
    // the improved rule's curve follows the original's, before the exploratory looks
    expect(m.indexOf("| 250 | 62 | 5 | 0.93 |")).toBeGreaterThan(m.indexOf("| 250 | 49 | 8 | 0.86 |"));
    expect(m.indexOf("| 375 | 51 | 13 | 0.8 |")).toBeLessThan(m.indexOf("## Exploratory looks"));
    // exploratory counts come after their heading, and none of them sits in a results table
    const expl = m.indexOf("## Exploratory looks");
    expect(m.indexOf("rescued, 0 lost")).toBeGreaterThan(expl);
    expect(m.indexOf("28 rescued, 4 lost")).toBeGreaterThan(expl);
    expect(m.split("\n").length).toBeLessThan(140);
  });

  it("the panel's controls and introductions leave no English outside the kept terms", () => {
    const cfg = { domain: "blocks" as const, blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
    const text = visible(createElement(PriorCvPanel, { cfg, params: { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 } }));
    expect(text).toContain("运行保存的复现");
    expect(leftovers(text, ALLOWED)).toEqual([]);
  });
});

describe("the value-of-computation lab in Chinese mode", () => {
  it("the lab, the explorer at a stopped and a running step, and the table leave no English outside the kept terms", () => {
    const keep = new Set([...ALLOWED, "Russell", "Wefald", "Principles", "of", "metareasoning", "Artificial", "Intelligence", "rational", "myopic", "value", "computation", "look-ahead"]);
    for (const el of [createElement(VocLab), createElement(VocExplorer), createElement(VocExplorer, { initialPolicy: "fixed12", initialSigma: 1, initialCost: 0.1 }), createElement(VocTable)]) {
      const text = visible(el);
      expect(leftovers(text, keep)).toEqual([]);
    }
    expect(visible(createElement(VocTable))).toContain("前瞻（look-ahead）");
  });
});

describe("the selecting-computations lab in Chinese mode", () => {
  it("the lab, the explorer for each rule, and the tables leave no English outside the kept terms", () => {
    const keep = new Set([...ALLOWED, "Hay", "Russell", "Tolpin", "Shimony", "Selecting", "Computations", "Theory", "and", "Applications", "UAI", "bandit", "simple", "regret", "cumulative", "uniform", "myopic", "look-ahead", "UCB1", "UCB", "Uniform", "ln"]);
    for (const el of [createElement(SelectComputationLab), createElement(SelectExplorer), createElement(SelectExplorer, { initialRule: "ucb1", initialArms: 3, initialBudget: 100 }), createElement(SelectExplorer, { initialRule: "myopic" }), createElement(SelectExplorer, { initialRule: "uniform" }), createElement(SelectTable)]) {
      expect(leftovers(visible(el), keep)).toEqual([]);
    }
    expect(visible(createElement(SelectTable))).toContain("简单遗憾");
  });
});

describe("the anytime-monitoring lab in Chinese mode", () => {
  it("the lab, the trained explorer for each state, and the tables leave no English outside the kept terms", () => {
    const keep = new Set([...ALLOWED, "Hansen", "Zilberstein", "Monitoring", "and", "control", "of", "anytime", "algorithms", "A", "dynamic", "programming", "approach", "Artificial", "Intelligence", "algorithm", "performance", "profile", "minimum", "spanning", "tree", "opt", "MST", "Markov"]);
    for (const el of [createElement(AnytimeMonitorLab), createElement(MonitorExplorer, { initialTrained: true }), createElement(MonitorExplorer, { initialTrained: true, initialState: "length", initialCost: 0.03 }), createElement(MonitorExplorer, { initialTrained: true, initialState: "ratio", initialRun: 5 }), createElement(MonitorTable)]) {
      expect(leftovers(visible(el), keep)).toEqual([]);
    }
    expect(visible(createElement(MonitorTable))).toContain("事后最优");
  }, 60000);
});
