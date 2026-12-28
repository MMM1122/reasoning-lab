import { mulberry32 } from "@/lib/random/rng";
import { describe, expect, it } from "vitest";
import { windowLook, WINDOW_START, WINDOW_SIZE, WINDOW_COUNT, plannedTestOrder, ORDER_TESTS, fixedRuleGrowthLook, FIXED_RULE_TEST, fittedGrowthLook, GROWTH_TEST, GROWTH_TRAINS, selectionDeferSets, fittedDeferSet, fittedSetLook, FITTED_LOOK_TEST, bottomShareSet, bottomShareLook, ownDeferSet, sizeConfigOf, BOTTOM_LOOK_TEST, LOWTAIL_PLANNED, LOWTAIL_TEST_BUDGET, sizeCfg, SIZE10_TEST, SIZE7_TEST, SIZE10_PLANNED, SIZE10_TEST_BUDGET, LOWTAIL_TEST, LOWTAIL_DEFER, startFFCounts, selectionDeferLook, DEFER_LOOK_TEST, DEFER_LOOK_BUDGETS, selectionSizeLook, sizeLookCfg, SIZE_LOOK_TEST, SIZE_LOOK_BUDGETS, SIZE_TEST, SIZE_TEST_BUDGET, selectionBudgetAware, AWARE_TEST, THREEWAY325_BUDGET, THREEWAY325_TEST, THREEWAY2_BUDGET, THREEWAY2_TEST, selectionThreeWay, THREEWAY_BUDGET, THREEWAY_TEST, selectionCellLook, cellCounts, ESTIMATE_TEST, IMPROVED_CURVE_TEST, IMPROVED3_TEST, IMPROVED4_BUDGET, IMPROVED4_TEST, IMPROVED2_BUDGET, IMPROVED2_TEST, IMPROVED_TEST, CURVE_BUDGETS, CURVE_TEST, TRY3_TEST, TRY3_THRESHOLD, selectionVariant, DEFAULT_PORTFOLIO, MEMBERS, combinedReplication, estimateReplication, oracleGap, selectionCells, selectionReplication, selectionFallbackCells, preregisteredSelectionCell, selectionSplitStartCells, pricedMean, breakEvenPrice, trainSelectStump, signTestPower, seedsForPower, sequentialSignTest, sequentialOperating, peekingStop, POWERED_TEST, REPLICATION_TEST, FIFTH_TEST, TRY2_BUDGET, TRY2_TEST, selectionAtBudget, SEQUENTIAL_START, sequentialReplication, selectionBudgetBoundary, selectionReconsider, selectionDomains, roadSelection, pricedPrior, regimeLarger, splitReplication, regimeSweep, signTestP, measureMembers, marginSweepReplication, stagnationSweepReplication, metaSweepReplication, type MetaSweepPoint, priorScreenAll, priorScreenFeatures, switchPointReplication, ResumableSearch, binOf, instanceFeature, learnPrior, bootstrapCI, priorReplication, meanCI, poolConfigs, portfolioBatch, priorCrossValidation, runPortfolio } from "@/lib/algorithms/portfolio";
import { round } from "@/lib/statistics/stats";
import { WINDOW_ROWS, FIXED_BYFF, RUNS_ROWS, FIXED_RULE_ROWS, GROWTH_ROWS, LOWTAIL_BYFF, FITTED_LOOK_ROWS, FITTED_TRAIN_CELLS, BOTTOM_LOOK_ROWS, SIZE_FF_COUNTS, LOWTAIL_META, LOWTAIL_ROWS, SIZE10_META, SIZE10_ROWS, SIZE10_BYFF, SIZE7_META, SIZE7_ROWS, SIZE7_BYFF, DEFER_LOOK_ROWS, SIZE_LOOK_BYFF, SIZE_LOOK_ROWS, AWARE_ROWS, CURVE_FF7, CURVE_ROWS, IMPROVED_CURVE_ROWS, IMPROVED_TESTS, VARIANT_TESTS } from "@/data/findings";
import { leagueInstance, type LeagueInstanceConfig } from "@/lib/algorithms/league";
import { groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { plan, planCost, simulatePlan, satisfiesGoal } from "@/lib/algorithms/planning";
import { jobRuns, runJob } from "@/lib/simulation/metaJobs";
import { work } from "@/lib/algorithms/work";
import { hFF } from "@/lib/algorithms/planning";
import { hLmCut } from "@/lib/algorithms/lmcut";

const blocks6: LeagueInstanceConfig = { domain: "blocks", blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };
const instance = (seed: number, cfg = blocks6) => {
  const d = leagueInstance(cfg, seed);
  return toProblem(d, groundReachable(d));
};
const seeds = Array.from({ length: 30 }, (_, i) => i + 1);

describe("heuristic portfolio", () => {
  it("each resumable search, run to the end, returns a valid plan; LM-cut's is the cheapest", () => {
    for (const seed of [1, 2, 3]) {
      const p = instance(seed);
      const best = planCost(plan(p, "ucs", 50000).plan!);
      for (const m of MEMBERS) {
        const s = new ResumableSearch(p, m);
        while (!s.done) s.step();
        const states = simulatePlan(p.init, s.plan!);
        expect(satisfiesGoal(new Set(states.at(-1)), p.goal)).toBe(true);
        if (m === "lmcut") expect(planCost(s.plan!)).toBe(best);
        else expect(planCost(s.plan!)).toBeGreaterThanOrEqual(best);
      }
    }
  });

  it("pausing and resuming does not change a search: fixed with budget B equals the member alone", () => {
    const p = instance(4);
    const s = new ResumableSearch(p, "ff");
    while (!s.done) s.step();
    const r = runPortfolio(p, "fixed", { ...DEFAULT_PORTFOLIO, fixedMember: "ff", budget: 10000 });
    expect(r.expansions).toBe(s.expanded);
    expect(r.cost).toBe(planCost(s.plan!));
  });

  it("charges every unit to one budget and never exceeds it", () => {
    for (const seed of seeds.slice(0, 10))
      for (const c of ["fixed", "round-robin", "meta", "cost", "learned"] as const)
        for (const params of [DEFAULT_PORTFOLIO, { ...DEFAULT_PORTFOLIO, budget: 60, metaEvery: 3, metaCost: 2, switchCost: 7, stagnation: 4 }]) {
          const r = runPortfolio(instance(seed), c, params);
          expect(r.total).toBe(r.expansions + params.metaCost * r.evaluations + params.switchCost * r.switches);
          expect(r.total).toBeLessThanOrEqual(params.budget);
          expect(r.expansions).toBe(MEMBERS.reduce((a, m) => a + r.share[m], 0));
          if (c === "fixed" || c === "round-robin") expect(r.overhead).toBe(0);
        }
  });

  it("round-robin shares stay within one slice of each other while all members are live", () => {
    const r = runPortfolio(instance(7), "round-robin", { ...DEFAULT_PORTFOLIO, slice: 5, budget: 31 });
    const shares = MEMBERS.map((m) => r.share[m]);
    expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(5);
  });

  it("30 seeded 6-block instances, B = 200: the fixed goal-count search misses one; both portfolios solve all 30, and round-robin needs less work than the meta-controller", { timeout: 60000 }, () => {
    const r = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, budget: 200 });
    const by = Object.fromEntries(r.summary.map((s) => [s.controller, s]));
    expect(by.fixed.solved).toBe(29);
    expect(by["round-robin"].solved).toBe(30);
    expect(by.meta.solved).toBe(30);
    expect(by["round-robin"].meanTotalCommon!).toBeLessThan(by.meta.meanTotalCommon!);
    expect(by.meta.meanOverhead).toBeGreaterThan(0);
    expect(r.memberAlone).toEqual({ gc: 29, ff: 30, lmcut: 30 });
    // identical seeds (and the same training seeds) give identical results
    expect(portfolioBatch(blocks6, seeds.slice(0, 5), { ...DEFAULT_PORTFOLIO, budget: 200 }, undefined, r.trainSeeds).rows).toEqual(r.rows.filter((x) => x.seed <= 5));
  });

  it("meta-reasoning can lose: expensive, frequent evaluation solves fewer instances than the fixed h_FF search", { timeout: 60000 }, () => {
    const params = { ...DEFAULT_PORTFOLIO, budget: 100, fixedMember: "ff" as const, metaEvery: 1, metaCost: 3 };
    const r = portfolioBatch({ ...blocks6, blocks: 7 }, seeds.slice(0, 10), params);
    const by = Object.fromEntries(r.summary.map((s) => [s.controller, s]));
    expect(by.meta.solved).toBeLessThan(by.fixed.solved);
  });

  it("runs as a meta-reasoning worker job", () => {
    const r = runJob({ kind: "portfolio", cfg: { ...blocks6, blocks: 4 }, seeds: [1, 2], params: DEFAULT_PORTFOLIO });
    expect(r.kind).toBe("portfolio");
    if (r.kind === "portfolio") expect(r.report.rows).toHaveLength(10);
  });
});

describe("portfolio with a work budget", () => {
  it("the work counter is deterministic, and an LM-cut evaluation costs more than an h_FF one", () => {
    const p = instance(3);
    const measure = (f: () => void) => {
      const b = work.actionChecks;
      f();
      return work.actionChecks - b;
    };
    const ff = measure(() => hFF(p, p.init));
    expect(measure(() => hFF(p, p.init))).toBe(ff);
    expect(measure(() => hLmCut(p, p.init))).toBeGreaterThan(ff);
  });

  it("charges work, keeps the overhead in the same unit, and overruns by at most one step", () => {
    const params = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 300, metaCost: 5, switchCost: 25 };
    for (const seed of seeds.slice(0, 8))
      for (const c of ["fixed", "round-robin", "meta", "cost"] as const) {
        const r = runPortfolio(instance(seed), c, { ...params, fixedMember: "lmcut" });
        expect(r.total).toBeCloseTo(r.work + r.overhead, 9);
        expect(r.work).toBeGreaterThanOrEqual(r.expansions); // every expansion scans the actions at least once
        if (!r.solved) expect(r.total).toBeLessThan(params.budget + 400);
      }
    // the same run twice gives the same work
    const a = runPortfolio(instance(5), "meta", params);
    const b = runPortfolio(instance(5), "meta", params);
    expect(b.work).toBe(a.work);
  });

  it("6 blocks, 30 seeds: counted in work (B = 500), the ranking flips: fixed goal-count needs the least, round-robin and meta pay for LM-cut", { timeout: 60000 }, () => {
    const r = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 });
    const by = Object.fromEntries(r.summary.map((s) => [s.controller, s]));
    expect(by.fixed.solved).toBe(30);
    expect(by["round-robin"].solved).toBe(30);
    expect(by.meta.solved).toBe(30);
    expect(by.fixed.meanTotalCommon!).toBeLessThan(by["round-robin"].meanTotalCommon!);
    expect(by["round-robin"].meanTotalCommon!).toBeLessThan(by.meta.meanTotalCommon!);
    expect(r.memberAlone.lmcut).toBe(4);
    expect(r.memberAlone.gc).toBe(30);
  });

  it("cost-aware controller, 6 blocks, 30 seeds: in work it beats round-robin and meta but not the fixed goal-count search; in expansions it is the worst portfolio", { timeout: 60000 }, () => {
    const w = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 });
    const bw = Object.fromEntries(w.summary.map((s) => [s.controller, s]));
    expect(bw.cost.solved).toBe(30);
    const m = (c: string) => Math.round(bw[c].meanTotalCommon!);
    // means over the 29 instances every controller solved (the learned controller misses one)
    expect(w.common).toBe(29);
    expect([m("fixed"), m("cost"), m("round-robin"), m("meta")]).toEqual([48, 71, 92, 111]);
    const e = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, budget: 200 });
    const be = Object.fromEntries(e.summary.map((s) => [s.controller, s]));
    expect(be.cost.solved).toBe(30);
    expect(be.cost.meanTotalCommon!).toBeGreaterThan(be.meta.meanTotalCommon!);
    expect(be.meta.meanTotalCommon!).toBeGreaterThan(be["round-robin"].meanTotalCommon!);
  });

  it("cost-aware controller waits for evidence, then takes the untried gamble only when stalled and short of budget", () => {
    const params = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };
    const r = runPortfolio(instance(11), "cost", params);
    expect(r.solved).toBe(true);
    const first = r.events.find((e) => e.kind === "evaluate")!;
    expect(first.note).toMatch(/^no progress yet, waiting/);
    const sw = r.events.filter((e) => e.kind === "switch");
    expect(sw).toHaveLength(1);
    expect(sw[0]).toMatchObject({ member: "gc", to: "ff" });
    expect(sw[0].note).toContain("stalled and will not finish");
    expect(r.share.lmcut).toBe(0);
  });

  it("learned prior, 6 blocks: learned on seeds 101–130, tested on 1–30; in expansions it needs 8 where round-robin needs 20, in work it misses one and trails", { timeout: 60000 }, () => {
    const e = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, budget: 200 });
    expect(e.trainSeeds).toEqual(seeds.map((s) => s + 100));
    const be = Object.fromEntries(e.summary.map((s) => [s.controller, s]));
    expect(be.learned.solved).toBe(30);
    expect([Math.round(be.learned.meanTotalCommon!), Math.round(be["round-robin"].meanTotalCommon!)]).toEqual([8, 20]);
    // per expansion, h_FF is the cheapest per unit of its own h(start)
    expect(e.prior.ff).toBeLessThan(e.prior.lmcut);
    expect(e.prior.lmcut).toBeLessThan(e.prior.gc);
    const w = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 });
    const bw = Object.fromEntries(w.summary.map((s) => [s.controller, s]));
    expect(bw.learned.solved).toBe(29);
    expect(Math.round(bw.learned.meanTotalCommon!)).toBe(85);
    expect(bw.learned.meanTotalCommon!).toBeGreaterThan(bw.fixed.meanTotalCommon!);
    // in work LM-cut's prior is by far the dearest
    expect(w.prior.lmcut).toBeGreaterThan(5 * w.prior.ff);
  });

  it("the prior is never learned on the test seeds, and a given prior is used as is", () => {
    expect(() => portfolioBatch(blocks6, [1, 2], DEFAULT_PORTFOLIO, undefined, [2, 3])).toThrow(/differ/);
    const prior = { gc: 1, ff: 1000, lmcut: 1000 };
    const r = runPortfolio(instance(3), "learned", { ...DEFAULT_PORTFOLIO, prior });
    expect(r.events[0].member).toBe("gc");
    expect(learnPrior(blocks6, [101, 102], DEFAULT_PORTFOLIO)).toEqual(learnPrior(blocks6, [101, 102], DEFAULT_PORTFOLIO));
  });

  it("per-bin prior, 5-fold cross-validated in work: lower mean on the 29 both solve (68.9 against 84.1), but it loses one instance the global prior solves", { timeout: 60000 }, () => {
    const r = priorCrossValidation(blocks6, seeds, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 });
    const by = Object.fromEntries(r.summary.map((x) => [x.prior, x]));
    expect([by.global.solved, by.conditional.solved]).toEqual([30, 29]);
    expect([round(by.global.meanCommon!, 1), round(by.conditional.meanCommon!, 1)]).toEqual([84.1, 68.9]);
    expect([r.better, r.worse]).toEqual([7, 2]);
    // every seed is scored exactly once, in its own fold
    expect(r.rows.map((x) => x.seed)).toEqual(seeds);
    for (const x of r.rows) expect(x.fold).toBe((x.seed - 1) % 5);
  });

  it("per-bin prior in expansions: no better (11.5 against 10.3), and the bins come from terciles of the feature", { timeout: 60000 }, () => {
    const r = priorCrossValidation(blocks6, seeds, { ...DEFAULT_PORTFOLIO, budget: 200 });
    const by = Object.fromEntries(r.summary.map((x) => [x.prior, x]));
    expect([round(by.global.meanCommon!, 1), round(by.conditional.meanCommon!, 1)]).toEqual([10.3, 11.5]);
    expect(r.fullTable.counts).toEqual([11, 10, 9]);
    expect(r.fullTable.thresholds.map((x) => round(x, 2))).toEqual([1.67, 2]);
  });

  it("a prior table picks the bin by h_FF / goal count at the start", () => {
    const table = { thresholds: [0], priors: [{ gc: 1000, ff: 1000, lmcut: 1000 }, { gc: 1000, ff: 1, lmcut: 1000 }], counts: [0, 0] };
    const p = instance(3);
    expect(instanceFeature(p)).toBeGreaterThan(0);
    const r = runPortfolio(p, "learned", { ...DEFAULT_PORTFOLIO, priorTable: table });
    expect(r.events[0].member).toBe("ff");
    expect(binOf(table, instanceFeature(p))).toBe(1);
  });

  it("meanCI is the mean ± 1.96 s / √n", () => {
    const r = meanCI([2, 4, 4, 4, 5, 5, 7, 9])!;
    expect(r.mean).toBe(5);
    // sample variance 32/7
    expect(round(r.half, 4)).toBe(round((1.96 * Math.sqrt(32 / 7)) / Math.sqrt(8), 4));
    expect(meanCI([3])!.half).toBe(Infinity);
    expect(meanCI([])).toBeNull();
  });

  it("pooling uses one size down and one up, never below 2", () => {
    expect(poolConfigs(blocks6).map((c) => c.blocks)).toEqual([5, 7]);
    expect(poolConfigs({ ...blocks6, domain: "gripper", balls: 2 }).map((c) => c.balls)).toEqual([3]);
    expect(poolConfigs({ ...blocks6, domain: "road" }).map((c) => c.packages)).toEqual([2, 4]);
  });

  it("pooled per-bin prior in work: per-bin −15.2 ± 15.9 and pooled −15.1 ± 18.1 against the global prior, neither clear at 95%; bins hold twice the instances", { timeout: 120000 }, () => {
    const r = priorCrossValidation(blocks6, seeds, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 }, 5, undefined, { pooled: true });
    const by = Object.fromEntries(r.summary.map((x) => [x.prior, x]));
    expect(r.poolSize).toBe(30);
    expect(r.common).toBe(29);
    expect([by.global.solved, by.conditional.solved, by.pooled.solved]).toEqual([30, 29, 29]);
    expect([round(by.conditional.diff!.mean, 1), round(by.conditional.diff!.half, 1)]).toEqual([-15.2, 15.9]);
    expect([round(by.pooled.diff!.mean, 1), round(by.pooled.diff!.half, 1)]).toEqual([-15.1, 18.1]);
    expect(by.global.diff).toBeNull();
    for (const k of ["conditional", "pooled"]) expect(Math.abs(by[k].diff!.mean)).toBeLessThan(by[k].diff!.half);
    expect(r.fullTable.counts).toEqual([11, 10, 9]);
    expect(r.pooledTable!.counts).toEqual([20, 22, 18]);
    // h_FF's per-bin intervals all narrow with the pool
    for (let b = 0; b < 3; b++) expect(r.pooledTable!.ci![b]!.ff).toBeLessThan(r.fullTable.ci![b]!.ff);
    // pooling only adds rows: the global and per-bin columns are the unpooled run's
    expect(round(by.conditional.meanCommon!, 1)).toBe(68.9);
  });

  it("the bootstrap interval is seeded, brackets the mean, and collapses for constant data", () => {
    const xs = [3, -1, 4, 1, -5, 9, 2, 6, -5, 3];
    const a = bootstrapCI(xs)!,
      b = bootstrapCI(xs)!;
    expect(a).toEqual(b);
    expect(a.lo).toBeLessThan(1.7);
    expect(a.hi).toBeGreaterThan(1.7);
    expect(bootstrapCI([2, 2, 2, 2])).toEqual({ lo: 2, hi: 2 });
    expect(bootstrapCI([1])).toBeNull();
  });

  it("30 seeds in work: the bootstrap excludes 0 for the per-bin prior ([−32.5, −1.3]) where the normal interval does not; 90 seeds: the saving shrinks to −2.5 ± 2.1 and both methods exclude 0", { timeout: 120000 }, () => {
    const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };
    const r30 = priorCrossValidation(blocks6, seeds, p, 5, undefined, { pooled: true });
    const c30 = r30.summary.find((x) => x.prior === "conditional")!;
    expect([round(c30.boot!.lo, 1), round(c30.boot!.hi, 1)]).toEqual([-32.5, -1.3]);
    expect(Math.abs(c30.diff!.mean)).toBeLessThan(c30.diff!.half);
    const r90 = priorCrossValidation(blocks6, Array.from({ length: 90 }, (_, i) => i + 1), p, 5, undefined, { pooled: true });
    const by = Object.fromEntries(r90.summary.map((x) => [x.prior, x]));
    expect(r90.common).toBe(89);
    expect([round(by.conditional.diff!.mean, 1), round(by.conditional.diff!.half, 1)]).toEqual([-2.5, 2.1]);
    expect([round(by.conditional.boot!.lo, 1), round(by.conditional.boot!.hi, 1)]).toEqual([-4.9, -0.6]);
    expect([round(by.pooled.diff!.mean, 1), round(by.pooled.diff!.half, 1)]).toEqual([2.1, 10]);
    expect([r90.better, r90.worse]).toEqual([6, 0]);
    expect(r90.fullTable.counts).toEqual([39, 22, 29]);
  });

  it("replication: the 90-seed per-bin saving in work is clear on seeds 1–90 only; fresh seeds give −0.4 ± 0.6, and on the robot and road the two priors choose identically", { timeout: 180000 }, () => {
    const rows = priorReplication(blocks6, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 });
    expect(rows.map((r) => [r.label, r.cfg.domain, r.seeds])).toEqual([
      ["original", "blocks", [1, 90]],
      ["fresh-seeds", "blocks", [91, 180]],
      ["other-domain", "gripper", [1, 90]],
      ["other-domain", "road", [1, 90]],
    ]);
    expect(rows.map((r) => r.clear)).toEqual([true, false, false, false]);
    expect([round(rows[1].diff!.mean, 1), round(rows[1].diff!.half, 1)]).toEqual([-0.4, 0.6]);
    expect(rows[1].common).toBe(88);
    expect([rows[2].identical, rows[3].identical]).toEqual([true, true]);
    expect(rows[0].identical).toBe(false);
  });
});

describe("prior feature fixed in advance: LM-cut / h_FF at the start", () => {
  it("the feature is LM-cut(start) / h_FF(start), and a table carrying it bins by it", () => {
    const p = instance(3);
    const x = instanceFeature(p, "lmcut-ff");
    expect(x).toBeCloseTo(hLmCut(p, p.init) / Math.max(1, hFF(p, p.init)), 12);
    const table = { feature: "lmcut-ff" as const, thresholds: [x - 1e-9], priors: [{ gc: 1000, ff: 1000, lmcut: 1000 }, { gc: 1000, ff: 1, lmcut: 1000 }], counts: [0, 0] };
    expect(runPortfolio(p, "learned", { ...DEFAULT_PORTFOLIO, priorTable: table }).events[0].member).toBe("ff");
    // the same thresholds read as h_FF / goal count put the instance in the other bin
    expect(runPortfolio(p, "learned", { ...DEFAULT_PORTFOLIO, priorTable: { ...table, feature: "ff-gc", thresholds: [instanceFeature(p) + 1] } }).events[0].member).not.toBe("ff");
  });

  it("replication with the new feature: no run is clear; on seeds 1–90, the robot and road the two priors choose identically, and fresh seeds give −0.2 ± 1.4", { timeout: 300000 }, () => {
    const rows = priorReplication(blocks6, { ...DEFAULT_PORTFOLIO, unit: "work", budget: 500, metaCost: 5, switchCost: 25 }, undefined, "lmcut-ff");
    expect(rows.map((r) => r.clear)).toEqual([false, false, false, false]);
    expect(rows.map((r) => r.identical)).toEqual([true, false, true, true]);
    expect([round(rows[1].diff!.mean, 1), round(rows[1].diff!.half, 1)]).toEqual([-0.2, 1.4]);
    expect([rows[1].better, rows[1].worse]).toEqual([1, 2]);
    expect(rows.map((r) => r.common)).toEqual([89, 88, 90, 82]);
  });

  it("on the robot LM-cut equals h_FF at every start, so the feature cannot split the instances", () => {
    for (let seed = 1; seed <= 10; seed++) expect(instanceFeature(instance(seed, { ...blocks6, domain: "gripper" }), "lmcut-ff")).toBe(1);
  });
});

describe("screening a prior feature before the replication", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };
  it("counts first searches changed in cross-validated folds; on seeds 1–90 the original feature changes 6 on the towers and none elsewhere, matching the replication's 6 instances that spent less", { timeout: 120000 }, () => {
    const rows = priorScreenAll(blocks6, p, "ff-gc");
    expect(rows.map((r) => [r.cfg.domain, r.changedStart, r.verdict])).toEqual([
      ["blocks", 6, "changes-starts"],
      ["gripper", 0, "switches-only"],
      ["road", 0, "switches-only"],
    ]);
    expect(rows.map((r) => r.instances)).toEqual([90, 90, 90]);
    expect([rows[0].screenRuns, rows[0].replicationRuns]).toEqual([270, 1800]);
  });

  it("LM-cut / h_FF: the robot has one feature value and cannot change any choice; on the towers a table without folds shows 7 changed starts that no fold reproduces", { timeout: 120000 }, () => {
    const rows = priorScreenAll(blocks6, p, "lmcut-ff");
    expect(rows.map((r) => [r.cfg.domain, r.distinct, r.changedStart, r.changedStartNoFolds, r.verdict])).toEqual([
      ["blocks", 14, 0, 7, "switches-only"],
      ["gripper", 1, 0, 0, "cannot-change"],
      ["road", 12, 0, 0, "switches-only"],
    ]);
  });
});

describe("screening five features, then replicating the one new feature that passes", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };
  it("on the robot and road no feature changes a first search; on the towers h_FF / goal count (6) and h_FF (4) pass", { timeout: 180000 }, () => {
    const rows = priorScreenFeatures(blocks6, p);
    expect(rows).toHaveLength(15);
    const passing = rows.filter((r) => r.changedStart > 0).map((r) => `${r.cfg.domain}:${r.feature}:${r.changedStart}`);
    expect(passing).toEqual(["blocks:ff-gc:6", "blocks:ff:4"]);
    // the shared measurements give the same screen as measuring for one feature
    const one = priorScreenAll(blocks6, p, "lmcut-ff");
    expect(rows.filter((r) => r.feature === "lmcut-ff").map((r) => [r.changedStart, r.changedStartNoFolds, r.distinct])).toEqual(one.map((r) => [r.changedStart, r.changedStartNoFolds, r.distinct]));
    expect(rows.filter((r) => r.verdict === "cannot-change").map((r) => `${r.cfg.domain}:${r.feature}`)).toEqual(["gripper:lmcut-ff", "gripper:gap", "road:gc"]);
  });

  it("h_FF at the start, replicated: 4 instances spend less on seeds 1–90 (as the screen's 4 changed starts), but no cell is clear and fresh seeds give −0.2 ± 1.4", { timeout: 300000 }, () => {
    const rows = priorReplication(blocks6, p, undefined, "ff");
    expect(rows.map((r) => r.clear)).toEqual([false, false, false, false]);
    expect([rows[0].better, rows[0].worse]).toEqual([4, 0]);
    expect([round(rows[0].diff!.mean, 1), round(rows[0].diff!.half, 1)]).toEqual([-1.8, 1.8]);
    expect([round(rows[0].boot!.lo, 1), round(rows[0].boot!.hi, 1)]).toEqual([-3.9, -0.2]);
    expect([round(rows[1].diff!.mean, 1), round(rows[1].diff!.half, 1)]).toEqual([-0.2, 1.4]);
    expect(rows.map((r) => r.identical)).toEqual([false, false, true, true]);
  });
});

describe("switch points: a different kind of prior", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };
  it("a switch point switches once, at the point, to the second cheapest start, with no evaluations; never means never", () => {
    const pr = instance(4);
    const r = runPortfolio(pr, "learned", { ...p, switchAfter: 10 });
    expect(r.evaluations).toBe(0);
    expect(r.switches).toBeLessThanOrEqual(1);
    if (r.switches) expect(r.events.find((e) => e.kind === "switch")!.at).toBeGreaterThanOrEqual(10);
    const never = runPortfolio(pr, "learned", { ...p, switchAfter: Infinity });
    expect([never.switches, never.evaluations]).toEqual([0, 0]);
  });

  it("replicated on four cells: clearly cheaper than the learned controller everywhere (towers −22.8 ± 5.3, road −131.8 ± 14.5), never better than a single point, so the gain is dropping the meta level, not the bins", { timeout: 300000 }, () => {
    const cells = switchPointReplication(blocks6, p);
    expect(cells.map((c) => [c.label, c.cfg.domain, c.clearVsLearned, c.clearBin])).toEqual([
      ["original", "blocks", true, false],
      ["fresh-seeds", "blocks", true, false],
      ["other-domain", "gripper", true, false],
      ["other-domain", "road", true, false],
    ]);
    expect([round(cells[0].report.vsLearned!.mean, 1), round(cells[0].report.vsLearned!.half, 1)]).toEqual([-22.8, 5.3]);
    expect([round(cells[3].report.vsLearned!.mean, 1), round(cells[3].report.vsLearned!.half, 1)]).toEqual([-131.8, 14.5]);
    for (const c of cells) expect(c.report.vsGlobalPoint).toEqual({ mean: 0, half: 0 });
    // every instance is scored once, in its own fold
    for (const c of cells) for (const r of c.report.rows) expect(r.fold).toBe((r.seed - c.seeds[0]) % 5);
  });
});


describe("meta evaluation sweep: break-even evaluation cost against never switching", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the learned controller's total is its free-evaluation total plus cost × evaluations, while the budget does not cut it short", () => {
    let checked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const prob = instance(seed);
      const free = runPortfolio(prob, "learned", { ...p, metaCost: 0 });
      const paid = runPortfolio(prob, "learned", p);
      if (free.solved && paid.solved && free.total + 5 * free.evaluations <= p.budget) {
        expect(paid.total).toBe(free.total + 5 * free.evaluations);
        expect(paid.switches).toBe(free.switches);
        if (free.evaluations > 0) checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(8);
  });

  it("on four cells it never clearly beats never switching, even with free evaluations; road loses clearly at 10, 25 and 50 expansions, and break-even is negative there", { timeout: 300000 }, () => {
    const cells = metaSweepReplication(blocks6, p);
    expect(cells.map((c) => `${c.label}-${c.cfg.domain}`)).toEqual(["original-blocks", "fresh-seeds-blocks", "other-domain-gripper", "other-domain-road"]);
    const below = (x: MetaSweepPoint) => !!x.freeDiff && x.freeDiff.mean + x.freeDiff.half < 0 && !!x.freeDiffBoot && x.freeDiffBoot.hi < 0;
    const above = (x: MetaSweepPoint) => !!x.freeDiff && x.freeDiff.mean - x.freeDiff.half > 0 && !!x.freeDiffBoot && x.freeDiffBoot.lo > 0;
    expect(cells.flatMap((c) => c.points).filter(below)).toHaveLength(0);
    const road = cells[3].points;
    expect(road.map(above)).toEqual([true, true, true, false]);
    expect(road.map((x) => round(x.breakEven!, 1))).toEqual([-28.2, -43.3, -19.1, -4.3]);
    expect(cells[0].points.map((x) => round(x.breakEven!, 2))).toEqual([-0.39, -1.53, -1.44, -7.58]);
    // the robot finishes before the 50th expansion: no evaluations, so it is never switching
    expect(cells[2].points.slice(2).map((x) => x.breakEven)).toEqual([null, null]);
    // evaluating less often means fewer evaluations
    for (const c of cells) for (let i = 1; i < c.points.length; i++) expect(c.points[i].meanEvaluations).toBeLessThanOrEqual(c.points[i - 1].meanEvaluations);
  });
});

describe("switching margin: the learned controller switches only when the alternative looks margin times cheaper", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("margin 1 is the learned controller as it is, and a larger margin never adds switches", () => {
    for (let seed = 1; seed <= 15; seed++) {
      const prob = instance(seed);
      expect(runPortfolio(prob, "learned", { ...p, switchMargin: 1 })).toEqual(runPortfolio(prob, "learned", p));
      const s1 = runPortfolio(prob, "learned", { ...p, switchMargin: 1 }).switches;
      expect(runPortfolio(prob, "learned", { ...p, switchMargin: 4 }).switches).toBeLessThanOrEqual(s1 + 1);
    }
  });

  it("on four cells no margin makes it clearly cheaper than never switching: 99% of switches follow stagnation, which no margin stops", { timeout: 300000 }, () => {
    const cells = marginSweepReplication(blocks6, p);
    const pts = cells.flatMap((c) => c.points);
    expect(pts).toHaveLength(16);
    expect(pts.filter((x) => !!x.diff && x.diff.mean + x.diff.half < 0)).toHaveLength(0);
    const switches = pts.reduce((a, x) => a + Math.round(x.meanSwitches * x.instances), 0);
    const stagnant = pts.reduce((a, x) => a + x.stagnantSwitches, 0);
    expect([switches, stagnant]).toEqual([352, 348]);
    // road: the same 80 switches at every margin, all after stagnation, and +131.8 ± 14.5 against never switching
    const road = cells[3].points;
    expect(road.map((x) => Math.round(x.meanSwitches * x.instances))).toEqual([80, 80, 80, 80]);
    expect(road.map((x) => x.stagnantSwitches)).toEqual([80, 80, 80, 80]);
    expect(`${round(road[0].diff!.mean, 1)}±${round(road[0].diff!.half, 1)}`).toBe("131.8±14.5");
  });
});

describe("stagnation threshold: write a search off later", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("on four cells a later write-off shrinks road's loss from +131.8 to +73.6 (80 switches to 9) but never beats never switching", { timeout: 300000 }, () => {
    const cells = stagnationSweepReplication(blocks6, p);
    const pts = cells.flatMap((c) => c.points);
    expect(pts.map((x) => x.stagnation).slice(0, 4)).toEqual([20, 50, 100, Infinity]);
    expect(pts.filter((x) => !!x.diff && x.diff.mean + x.diff.half < 0)).toHaveLength(0);
    const road = cells[3].points;
    expect(road.map((x) => Math.round(x.meanSwitches * x.instances))).toEqual([80, 24, 9, 10]);
    expect(road.map((x) => round(x.diff!.mean, 1))).toEqual([131.8, 90.9, 73.6, 73.9]);
    // the default threshold is the margin-1 learned controller
    expect(`${round(road[0].diff!.mean, 1)}±${round(road[0].diff!.half, 1)}`).toBe("131.8±14.5");
    // with no write-off, no switch follows stagnation
    for (const c of cells) expect(c.points[3].stagnantSwitches).toBe(0);
  });
});

describe("both fixes for the learned controller: stagnation 100 and evaluation every 100 expansions", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("on four cells it comes close to never switching only by almost never evaluating, and road still loses clearly (+8.8 ± 5.8)", { timeout: 300000 }, () => {
    const cells = combinedReplication(blocks6, p);
    expect(cells[0].points.map((x) => x.variant)).toEqual(["as-is", "stagnation-100", "every-100", "both", "both-free"]);
    const both = cells.map((c) => c.points.find((x) => x.variant === "both")!);
    expect(both.map((x) => `${round(x.diff!.mean, 1)}±${round(x.diff!.half, 1)}`)).toEqual(["2.4±2.9", "-0.3±1.7", "0±0", "8.8±5.8"]);
    // fewer than one evaluation per instance on average
    for (const x of both) expect(x.meanEvaluations).toBeLessThan(1);
    // evaluating every 100 expansions does nearly all the work: with it, stagnation 20 or 100 makes no difference
    for (const c of cells) expect(c.points.find((x) => x.variant === "every-100")!.diff).toEqual(c.points.find((x) => x.variant === "both")!.diff);
    expect(cells.map((c) => (c.breakEven === null ? null : round(c.breakEven, 2)))).toEqual([-7.58, 7.24, null, -4.3]);
    // the as-is row is the learned controller the earlier sweeps measured
    expect(`${round(cells[3].points[0].diff!.mean, 1)}±${round(cells[3].points[0].diff!.half, 1)}`).toBe("131.8±14.5");
  });
});

describe("a shrinkage estimate of remaining cost for the learned controller", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("with k ≥ 4 it never switches, so it loses exactly its evaluation cost and ties never switching when evaluation is free", { timeout: 300000 }, () => {
    const cells = estimateReplication(blocks6, p);
    expect(cells[0].points.map((x) => x.variant)).toEqual(["as-is", "shrink-1", "shrink-4", "shrink-16", "shrink-4-every-100", "shrink-4-free"]);
    const at = (c: (typeof cells)[number], v: string) => c.points.find((x) => x.variant === v)!;
    for (const c of cells) {
      expect(at(c, "shrink-4").meanSwitches).toBe(0);
      expect(at(c, "shrink-16").diff).toEqual(at(c, "shrink-4").diff);
      // no switches: every instance is solved exactly as never switching would, so free evaluations tie to the unit
      expect(at(c, "shrink-4-free").diff!.mean).toBe(0);
      // and the paid version's loss is its evaluation cost: metaCost × evaluations
      expect(at(c, "shrink-4").diff!.mean).toBeCloseTo(p.metaCost * at(c, "shrink-4").meanEvaluations, 6);
    }
    // k = 1 still switches on road (42 times) and still loses clearly there, less than as-is (131.8)
    const road = cells[3];
    expect(Math.round(at(road, "shrink-1").meanSwitches * at(road, "shrink-1").instances)).toBe(42);
    expect(`${round(at(road, "shrink-1").diff!.mean, 1)}±${round(at(road, "shrink-1").diff!.half, 1)}`).toBe("95.9±12.2");
    expect(cells.map((c) => `${round(at(c, "shrink-4-every-100").diff!.mean, 1)}±${round(at(c, "shrink-4-every-100").diff!.half, 1)}`)).toEqual(["1±0.4", "0.7±0.4", "0±0", "4.8±0.5"]);
  });
});

describe("splitting effort between the two best members instead of switching", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("charges every unit to one budget and alternates between the pair in proportion to its share", () => {
    const d = leagueInstance(blocks6, 3);
    const r = runPortfolio(toProblem(d, groundReachable(d)), "learned", { ...p, splitBudget: true });
    expect(r.total).toBe(r.work + r.overhead);
    expect(r.overhead).toBe(p.metaCost * r.evaluations + p.switchCost * r.switches);
    expect(r.events.some((e) => e.note?.startsWith("split:"))).toBe(true);
  });

  it("is clearly dearer than never switching on every cell, even with free evaluations and switches", { timeout: 300000 }, () => {
    const cells = splitReplication(blocks6, p);
    expect(cells[0].points.map((x) => x.variant)).toEqual(["as-is", "split", "split-shrink-4", "split-every-100", "split-free"]);
    const at = (c: (typeof cells)[number], v: string) => c.points.find((x) => x.variant === v)!;
    for (const c of cells) expect(at(c, "split-free").diff!.mean - at(c, "split-free").diff!.half).toBeGreaterThan(0);
    expect(cells.map((c) => `${round(at(c, "split-free").diff!.mean, 1)}±${round(at(c, "split-free").diff!.half, 1)}`)).toEqual(["57.1±14.8", "49.7±12.5", "38±6.3", "110.3±48.2"]);
    // on road splitting runs out of budget: 74 instances are solved only by never switching
    expect(at(cells[3], "split").neverOnly).toBe(74);
    expect(at(cells[2], "split-every-100").diff!.mean).toBe(0);
  });
});

describe("is there a regime where the meta level pays", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the sign test matches hand values", () => {
    expect(signTestP(0, 0)).toBe(1);
    expect(signTestP(5, 5)).toBe(1);
    // 0 of 5: 2 × (1/2)^5
    expect(signTestP(0, 5)).toBeCloseTo(0.0625, 10);
    expect(signTestP(6, 0)).toBeCloseTo(0.03125, 10);
  });

  it("over two budgets, two sizes and three domains no controller is clearly cheaper or solves clearly more than never switching", { timeout: 600000 }, () => {
    const cells = regimeSweep(blocks6, p);
    expect(cells).toHaveLength(12);
    for (const c of cells)
      for (const pt of c.points) {
        const cheaper = !!pt.diff && pt.diff.mean + pt.diff.half < 0;
        const more = pt.learnedOnly > pt.neverOnly && signTestP(pt.learnedOnly, pt.neverOnly) < 0.05;
        expect(cheaper || more).toBe(false);
      }
    const at = (d: string, size: string, b: number) => cells.find((c) => c.cfg.domain === d && c.size === size && c.budget === b)!;
    // one size up at 250 the first-ranked towers search fails on 38 of 90, and splitting rescues only 5 while losing 33
    const big = at("blocks", "larger", 250);
    expect(big.cfg.blocks).toBe(8);
    expect(big.neverFailed).toBe(38);
    expect(big.points.map((x) => `${x.learnedOnly}/${x.neverOnly}`)).toEqual(["1/11", "0/0", "5/33"]);
    // road one size up at 250: nothing solves anything
    expect(at("road", "larger", 250).neverFailed).toBe(90);
    // at the panel's own size the first-ranked search almost never fails
    expect(cells.filter((c) => c.size === "as-set").map((c) => c.neverFailed)).toEqual([0, 0, 0, 0, 1, 0]);
    // the virtual best solver: 26 rescuable instances in all, 105 that no member solves, and real room only on larger towers at 1,000
    expect(cells.reduce((a, c) => a + c.oracle.rescuable, 0)).toBe(26);
    expect(cells.reduce((a, c) => a + c.oracle.vbsFailed, 0)).toBe(105);
    const roomy = at("blocks", "larger", 1000).oracle;
    expect([roomy.best, round(roomy.meanNever, 1), round(roomy.meanVbs, 1)]).toEqual(["ff", 279.2, 176.5]);
    for (const c of cells) {
      expect(c.oracle.meanVbs).toBeLessThanOrEqual(Math.min(c.oracle.meanNever, c.oracle.meanBest) + 1e-9);
      if (c !== at("blocks", "larger", 1000) && c.oracle.common) expect((c.oracle.meanNever - c.oracle.meanVbs) / c.oracle.meanNever).toBeLessThan(0.11);
    }
  });
});

describe("a different third member for the portfolio", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("greedy best-first on h_add in the LM-cut slot solves every larger towers instance at 250 that the standard members miss", () => {
    const big = { domain: "blocks" as const, blocks: 8, balls: 7, locations: 8, trucks: 2, packages: 5 };
    let std = 0,
      add = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const a = measureMembers(big, seed, { ...p, budget: 250 })!;
      const b = measureMembers(big, seed, { ...p, budget: 250, memberKinds: { lmcut: "add" } })!;
      if (a.solved.gc || a.solved.ff || a.solved.lmcut) std++;
      if (b.solved.lmcut) add++;
      // the other slots are untouched
      expect([b.solved.gc, b.solved.ff]).toEqual([a.solved.gc, a.solved.ff]);
    }
    expect(add).toBe(20);
    expect(std).toBeLessThan(20);
  });

  it("with h_add as the third member the first-ranked search never fails, so the meta level has nothing to rescue and still pays nowhere", { timeout: 600000 }, () => {
    const cells = regimeSweep(blocks6, p, undefined, { lmcut: "add" });
    expect(cells.map((c) => c.neverFailed)).toEqual(Array(12).fill(0));
    for (const c of cells)
      for (const pt of c.points) {
        expect(pt.learnedOnly).toBe(0);
        expect(!!pt.diff && pt.diff.mean + pt.diff.half < 0).toBe(false);
      }
    // both fixes leave the controller exactly at never switching
    for (const c of cells) expect(c.points.find((x) => x.variant === "switch-tuned")!.diff!.mean).toBe(0);
    // and the oracle has nothing to add: the first-ranked member is already the cheapest on every instance
    for (const c of cells) expect([c.oracle.rescuable, c.oracle.meanVbs]).toEqual([0, c.oracle.meanNever]);
  });

  it("the virtual best solver takes the cheapest solving member per instance and counts what nothing solves", () => {
    const m = (seed: number, total: Record<string, number>, solved: Record<string, boolean>) => ({ seed, feature: 0, ratio: { gc: 0, ff: 0, lmcut: 0 }, solved: solved as Record<"gc" | "ff" | "lmcut", boolean>, total: total as Record<"gc" | "ff" | "lmcut", number> });
    const run = (solved: boolean, total: number) => ({ solved, total }) as unknown as ReturnType<typeof runPortfolio>;
    const ms = [m(1, { gc: 10, ff: 30, lmcut: 50 }, { gc: true, ff: true, lmcut: true }), m(2, { gc: 50, ff: 20, lmcut: 50 }, { gc: false, ff: true, lmcut: false }), m(3, { gc: 50, ff: 50, lmcut: 50 }, { gc: false, ff: false, lmcut: false })];
    const g = oracleGap(ms, new Map([[1, run(true, 12)], [2, run(false, 50)], [3, run(false, 50)]]));
    expect(g).toEqual({ instances: 3, vbsFailed: 1, best: "ff", bestFailed: 1, rescuable: 1, common: 1, meanNever: 12, meanBest: 30, meanVbs: 10 });
  });
});

describe("algorithm selection instead of switching", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("a split chosen on training spend picks the cheaper member on each side, and a constant member when no split helps", () => {
    const m = (seed: number, ff: number, gcT: number, ffT: number) => ({ seed, feature: 0, h0: { gc: 3, ff, lmcut: 2 }, ratio: { gc: 0, ff: 0, lmcut: 0 }, solved: { gc: true, ff: true, lmcut: true }, total: { gc: gcT, ff: ffT, lmcut: 999 } });
    // small h_FF: the FF search is cheap; large: the goal-count search is
    const ms = [m(1, 4, 50, 10), m(2, 5, 60, 12), m(3, 12, 20, 90), m(4, 14, 25, 80)];
    const s = trainSelectStump(ms, "ff", 1000);
    expect([s.feature, s.threshold, s.below, s.above, s.trainTotal]).toEqual(["ff", 8.5, "ff", "gc", 67]);
    const flat = trainSelectStump([m(1, 4, 10, 50), m(2, 9, 10, 60)], "ff", 1000);
    expect([flat.threshold, flat.below, flat.above]).toEqual([Infinity, "gc", "gc"]);
  });

  it("one size up, choosing a member at the start solves clearly more at 250 and is not reliably better at 1,000", { timeout: 600000 }, () => {
    const cells = selectionCells(blocks6, p);
    const at = (b: number) => cells.find((c) => c.budget === b)!.report;
    const row = (b: number, s: string, f?: string) => at(b).rows.find((r) => r.selector === s && r.feature === f)!;
    // never switching runs exactly the prior's first choice
    for (const b of [250, 1000]) expect(at(b).never.mean).toBeCloseTo(row(b, "prior").mean, 9);
    const c250 = row(250, "chosen");
    expect([c250.selOnly, c250.priorOnly, c250.failed]).toEqual([10, 0, 28]);
    expect(signTestP(c250.selOnly, c250.priorOnly)).toBeLessThan(0.05);
    expect(round(c250.recovered!, 2)).toBe(0.39);
    expect([row(250, "prior").failed, row(250, "oracle").failed]).toEqual([38, 21]);
    const c1000 = row(1000, "chosen");
    expect([c1000.selOnly, c1000.priorOnly]).toEqual([2, 7]);
    expect(c1000.diffBoot!.hi).toBeGreaterThan(0);
    expect(round(c1000.recovered!, 2)).toBe(0.25);
    expect(c1000.features).toHaveLength(5);
    // the oracle is a lower bound on every selector's spend
    for (const b of [250, 1000]) for (const r of at(b).rows) expect(r.mean).toBeGreaterThanOrEqual(row(b, "oracle").mean - 1e-9);
  });
});

describe("replicating algorithm selection", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("on fresh towers seeds the gain at 250 is no longer clear; pooled over 180 seeds it is small but clear; road needs only the best single member", { timeout: 600000 }, () => {
    const cells = selectionReplication(blocks6, p);
    const cell = (d: string, a: number, b: number) => cells.find((c) => c.cfg.domain === d && c.seeds[0] === a && c.seeds[1] === b)!.report;
    const row = (r: ReturnType<typeof cell>, s: string) => r.rows.find((x) => x.selector === s)!;
    const only = (r: ReturnType<typeof cell>, s: string) => `${row(r, s).selOnly}/${row(r, s).priorOnly}`;
    expect(cells).toHaveLength(7);
    // the original result, then fresh seeds, then pooled
    expect(only(cell("blocks", 1, 90), "chosen")).toBe("10/0");
    expect(only(cell("blocks", 91, 180), "chosen")).toBe("4/2");
    expect(signTestP(4, 2)).toBeGreaterThan(0.05);
    expect(only(cell("blocks", 1, 180), "chosen")).toBe("7/0");
    expect(signTestP(7, 0)).toBeLessThan(0.05);
    expect(row(cell("blocks", 1, 180), "oracle").selOnly).toBe(31);
    // road: the prior's first choice fails everywhere and the best single member does what selection does
    for (const [a, b, n] of [[1, 90, 6], [91, 180, 5]] as const) {
      const r = cell("road", a, b);
      expect(row(r, "prior").failed).toBe(90);
      expect(only(r, "chosen")).toBe(`${n}/0`);
      expect(only(r, "single")).toBe(`${n}/0`);
    }
    // robot: nothing fails, nothing to gain
    for (const [a, b] of [[1, 90], [91, 180]] as const) expect(row(cell("gripper", a, b), "oracle").selOnly).toBe(0);
  });
});

describe("selection with one fallback", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("no switch point beats selection alone: at 250 every fallback loses many instances, at 1,000 none removes selection's extra failures", { timeout: 600000 }, () => {
    const cells = selectionFallbackCells(blocks6, p);
    const at = (b: number, sh: number) => cells.find((c) => c.budget === b)!.points.find((x) => x.share === sh)!;
    const o = (x: { selOnly: number; priorOnly: number }) => `${x.selOnly}/${x.priorOnly}`;
    // selection alone, pooled over 180 seeds
    expect(o(at(250, Infinity).selected)).toBe("7/0");
    expect(o(at(250, Infinity).prior)).toBe("0/0");
    expect([o(at(250, 0.25).selected), o(at(250, 0.5).selected), o(at(250, 0.75).selected)]).toEqual(["6/50", "3/23", "5/7"]);
    expect([o(at(1000, Infinity).selected), o(at(1000, 0.5).selected)]).toEqual(["3/8", "4/8"]);
    for (const sh of [0.25, 0.5, 0.75]) {
      // at 250 every fallback nets less than selection alone; at 1,000 every one still loses more instances than it saves
      expect(at(250, sh).selected.selOnly - at(250, sh).selected.priorOnly).toBeLessThan(7);
      expect(at(1000, sh).selected.priorOnly).toBeGreaterThan(at(1000, sh).selected.selOnly);
    }
  });

  it("startWith overrides the prior's ranking for the start and the runner-up", () => {
    const pr = instance(3);
    const r = runPortfolio(pr, "learned", { ...p, budget: 300, switchAfter: 50, startWith: ["lmcut", "ff"] });
    const sw = r.events.find((e) => e.kind === "switch");
    expect(r.events[0].member).toBe("lmcut");
    if (sw) expect([sw.member, sw.to]).toEqual(["lmcut", "ff"]);
  });
});

describe("a pre-registered selection test", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the rule fixed on seeds 1–180 solves 6 more and 1 fewer on 181–360: the right direction, not clear", { timeout: 600000 }, () => {
    const r = preregisteredSelectionCell(blocks6, p);
    expect(r.cfg.blocks).toBe(8);
    expect(r.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    expect([r.selOnly, r.priorOnly, r.rescuable, r.instances]).toEqual([6, 1, 25, 180]);
    // in-sample, on the seeds the rule was chosen on
    expect([r.trainSelOnly, r.trainPriorOnly, r.trainInstances]).toEqual([7, 0, 180]);
    // a 180-seed test at this test's rates is clear only about a third of the time; even the training rates give 70%
    expect(signTestPower(180, 6 / 180, 1 / 180)).toBeCloseTo(0.315, 3);
    expect(signTestPower(180, 7 / 180, 0)).toBeCloseTo(0.704, 3);
    expect(seedsForPower(6 / 180, 1 / 180)).toBe(420);
    expect(signTestP(r.selOnly, r.priorOnly)).toBeCloseTo(0.125, 9);
    // the paired spend interval includes zero
    expect(r.diffBoot!.lo).toBeLessThan(0);
    expect(r.diffBoot!.hi).toBeGreaterThan(0);
  });
});

describe("the powered pre-registered test", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the same rule on 420 fresh seeds (361–780) rescues 14 and loses 3: clear at p < 0.05; the sequential test stops at 184", { timeout: 600000 }, () => {
    const r = preregisteredSelectionCell(blocks6, p, undefined, POWERED_TEST);
    expect(r.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    expect([r.selOnly, r.priorOnly, r.rescuable, r.instances]).toEqual([14, 3, 54, 420]);
    expect(signTestP(14, 3)).toBeLessThan(0.05);
    expect(r.outcomes.filter((o) => o === 1)).toHaveLength(14);
    expect(r.outcomes.filter((o) => o === -1)).toHaveLength(3);
    expect(sequentialSignTest(r.outcomes, 6 / 7)).toMatchObject({ decision: "effect", stoppedAt: 184, rescues: 6, losses: 0 });
    expect(peekingStop(r.outcomes)).toBe(184);
  });
});

describe("the replication of the powered test", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the same rule on 600 fresh seeds (781–1380) rescues 16 and loses 6: p ≈ 0.052, so the locked decision rule calls it a failure", { timeout: 600000 }, () => {
    expect(REPLICATION_TEST).toEqual([781, 1380]);
    const r = preregisteredSelectionCell(blocks6, p, undefined, REPLICATION_TEST);
    expect(r.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    expect([r.selOnly, r.priorOnly, r.rescuable, r.instances]).toEqual([16, 6, 98, 600]);
    expect(signTestP(16, 6)).toBeGreaterThan(0.05);
    expect(signTestP(16, 6)).toBeCloseTo(0.0525, 4);
    expect(r.outcomes.filter((o) => o !== 0)).toHaveLength(22);
    expect(jobRuns({ kind: "selectreplication", cfg: blocks6, seeds: Array.from({ length: 600 }, (_, i) => i + 781), params: p })).toBe(1800);
  });
});

describe("the fifth try, planned as the first of three tries sharing a fresh budget", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the same rule on 1,120 fresh seeds (1533–2652) rescues 48 and loses 21: p ≈ 0.0016, below its 2.5% share and below 1%", { timeout: 600000 }, () => {
    expect(FIFTH_TEST).toEqual([1533, 2652]);
    const r = preregisteredSelectionCell(blocks6, p, undefined, FIFTH_TEST);
    expect(r.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    expect([r.selOnly, r.priorOnly, r.instances]).toEqual([48, 21, 1120]);
    expect(signTestP(48, 21)).toBeLessThan(0.01);
    expect(signTestP(48, 21)).toBeCloseTo(0.00155, 5);
    expect(jobRuns({ kind: "selectfifth", cfg: blocks6, seeds: Array.from({ length: 1120 }, (_, i) => i + 1533), params: p })).toBe(3360);
    // the disagreements kept for the exploratory look: every loss lies above the split, where the rule picks goal count
    const ds = r.disagreements!;
    expect(ds).toHaveLength(69);
    expect(ds.filter((d) => d.outcome === 1)).toHaveLength(48);
    const side = (below: boolean, o: 1 | -1) => ds.filter((d) => (d.h0.ff <= 5.5) === below && d.outcome === o).length;
    expect([side(true, 1), side(true, -1), side(false, 1), side(false, -1)]).toEqual([22, 0, 26, 21]);
    expect(ds.filter((d) => d.h0.ff === 6 && d.outcome === -1)).toHaveLength(14);
    for (const d of ds) expect(d.rule).toBe(d.h0.ff <= 5.5 ? "ff" : "gc");
  });
});

describe("try 2: the same rule at budget 300", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the pilot at 300 on seeds 361–780 rescues 10 and loses 2, as the boundary sweep's measurements give", { timeout: 600000 }, () => {
    const pilot = selectionAtBudget(blocks6, p, TRY2_BUDGET, [361, 780]);
    expect([pilot.selOnly, pilot.priorOnly, pilot.instances]).toEqual([10, 2, 420]);
    expect(pilot.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    const b = selectionBudgetBoundary(blocks6, p, [TRY2_BUDGET]);
    expect([b.rows[0].selOnly, b.rows[0].priorOnly]).toEqual([10, 2]);
  });

  it("on 2,540 fresh seeds (2653–5192) it rescues 85 and loses 32: p ≈ 0.000001, below its 1.25% share", { timeout: 900000 }, () => {
    expect(TRY2_TEST).toEqual([2653, 5192]);
    const r = selectionAtBudget(blocks6, p, TRY2_BUDGET, TRY2_TEST);
    expect([r.selOnly, r.priorOnly, r.instances, r.budget]).toEqual([85, 32, 2540, 300]);
    expect(signTestP(85, 32)).toBeLessThan(0.0125);
    expect(r.outcomes.filter((o) => o !== 0)).toHaveLength(117);
  });
});

describe("try 3: h_FF = 6 moved to the other side of the split, and the estimation curve", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("the exploratory pilot on the fifth try's seeds: the variant alone solves 28, the rule alone 4, all at h_FF = 6", { timeout: 600000 }, () => {
    const r = selectionVariant(blocks6, p, FIFTH_TEST);
    expect([r.variantOnly, r.originalOnly, r.differ, r.instances]).toEqual([28, 4, 83, 1120]);
    expect(r.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    expect(r.variant).toEqual({ ...r.rule, threshold: TRY3_THRESHOLD });
    expect(VARIANT_TESTS.find((x) => x.id === "v6pilot")).toMatchObject({ rescued: 28, lost: 4, seeds: FIFTH_TEST });
    // the variant against the prior on the same seeds
    expect(r.vsPrior).toEqual({ rescued: 59, lost: 8 });
  });

  it("on 1,120 fresh seeds (5193–6312) the variant alone solves 30 and the rule alone 7: p ≈ 0.0002, below its 1.25% share", { timeout: 600000 }, () => {
    expect(TRY3_TEST).toEqual([5193, 6312]);
    const r = selectionVariant(blocks6, p, TRY3_TEST);
    expect([r.variantOnly, r.originalOnly, r.differ, r.instances]).toEqual([30, 7, 100, 1120]);
    expect(signTestP(30, 7)).toBeLessThan(0.0125);
    expect(r.outcomes.filter((o) => o !== 0)).toHaveLength(37);
    expect(VARIANT_TESTS.find((x) => x.id === "try3")).toMatchObject({ rescued: 30, lost: 7, seeds: TRY3_TEST });
    // the improved rule against the prior on these seeds: the pilot that sized its own test
    expect(r.vsPrior).toEqual({ rescued: 67, lost: 6 });
    expect(IMPROVED_TESTS.find((x) => x.id === "improvedpilot")).toMatchObject({ rescued: 67, lost: 6, seeds: TRY3_TEST });
  });

  it("the estimation curve on seeds 6313–7312 matches the recorded rows, and its disagreements thin out with the budget", { timeout: 600000 }, () => {
    const r = selectionBudgetBoundary(blocks6, p, CURVE_BUDGETS, undefined, CURVE_TEST);
    expect(r.rows.map((x) => ({ budget: x.budget, rescued: x.selOnly, lost: x.priorOnly }))).toEqual(CURVE_ROWS);
    expect(r.instances).toBe(1000);
    const d = r.rows.map((x) => x.selOnly + x.priorOnly);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeLessThanOrEqual(d[i - 1]);
    // split by h_FF(start): the cells add up to each row, the rule never loses below its split, and h_FF = 7 turns
    for (const row of r.rows) expect([row.byFF!.reduce((a, c) => a + c.rescued, 0), row.byFF!.reduce((a, c) => a + c.lost, 0)]).toEqual([row.selOnly, row.priorOnly]);
    for (const row of r.rows) expect(row.byFF!.filter((c) => c.ff <= 5.5).every((c) => c.lost === 0)).toBe(true);
    const at7 = r.rows.map((row) => row.byFF!.find((c) => c.ff === 7)!);
    expect([at7[0].rescued, at7[0].lost, at7[4].rescued, at7[4].lost]).toEqual([9, 3, 1, 5]);
  });

  it("the improved rule against the prior on 260 fresh seeds (7313–7572): 18 against 0, below its 2.5% share", { timeout: 600000 }, () => {
    expect(IMPROVED_TEST).toEqual([7313, 7572]);
    const r = selectionVariant(blocks6, p, IMPROVED_TEST);
    expect([r.vsPrior.rescued, r.vsPrior.lost, r.instances]).toEqual([18, 0, 260]);
    expect(signTestP(18, 0)).toBeLessThan(0.025);
    expect(IMPROVED_TESTS.find((x) => x.id === "improved1")).toMatchObject({ rescued: 18, lost: 0, seeds: IMPROVED_TEST });
  });

  it("the improved rule at budget 300: 56 against 4 on the curve's seeds (its pilot), 11 against 3 on seeds 7573–7842 (p ≈ 0.057, misses 2.5%)", { timeout: 600000 }, () => {
    const pilot = selectionAtBudget(blocks6, p, IMPROVED2_BUDGET, CURVE_TEST, undefined, undefined, TRY3_THRESHOLD);
    expect([pilot.selOnly, pilot.priorOnly, pilot.instances]).toEqual([56, 4, 1000]);
    expect(pilot.rule.threshold).toBe(TRY3_THRESHOLD);
    // without the threshold it is the original rule, matching the curve's 300 row
    const orig = selectionAtBudget(blocks6, p, IMPROVED2_BUDGET, CURVE_TEST);
    expect([orig.selOnly, orig.priorOnly]).toEqual([38, 9]);
    expect(IMPROVED2_TEST).toEqual([7573, 7842]);
    const r = selectionAtBudget(blocks6, p, IMPROVED2_BUDGET, IMPROVED2_TEST, undefined, undefined, TRY3_THRESHOLD);
    expect([r.selOnly, r.priorOnly, r.instances]).toEqual([11, 3, 270]);
    expect(signTestP(11, 3)).toBeGreaterThan(0.025);
    expect(IMPROVED_TESTS.find((x) => x.id === "improved2")).toMatchObject({ rescued: 11, lost: 3, seeds: IMPROVED2_TEST, budget: 300 });
    expect(IMPROVED_TESTS.find((x) => x.id === "improved300pilot")).toMatchObject({ rescued: 56, lost: 4, seeds: CURVE_TEST, budget: 300 });
  });

  it("the estimate on 2,000 fresh seeds (7843–9842): the improved rule against the prior 108 against 8, against the rule 54 against 7", { timeout: 900000 }, () => {
    expect(ESTIMATE_TEST).toEqual([7843, 9842]);
    const r = selectionVariant(blocks6, p, ESTIMATE_TEST);
    expect([r.vsPrior.rescued, r.vsPrior.lost, r.variantOnly, r.originalOnly, r.instances]).toEqual([108, 8, 54, 7, 2000]);
    expect(IMPROVED_TESTS.find((x) => x.id === "improvedest")).toMatchObject({ rescued: 108, lost: 8, seeds: ESTIMATE_TEST, kind: "estimate" });
  });

  it("the new try at 300 on seeds 10843–11192: 18 against 2, below its 2.5% share", { timeout: 600000 }, () => {
    expect(IMPROVED3_TEST).toEqual([10843, 11192]);
    const r = selectionAtBudget(blocks6, p, IMPROVED2_BUDGET, IMPROVED3_TEST, undefined, undefined, TRY3_THRESHOLD);
    expect([r.selOnly, r.priorOnly, r.instances]).toEqual([18, 2, 350]);
    expect(signTestP(18, 2)).toBeLessThan(0.025);
    expect(IMPROVED_TESTS.find((x) => x.id === "improved3")).toMatchObject({ rescued: 18, lost: 2, seeds: IMPROVED3_TEST, budget: 300, kind: "preregistered" });
  });

  it("inside the h_FF = 7 cell of both curves: the rule always picks goal count, the prior sometimes h_FF, and the rows reproduce the curves' cells", { timeout: 900000 }, () => {
    const a = selectionCellLook(blocks6, p, 7, [...CURVE_BUDGETS], CURVE_TEST);
    expect([a.instances, a.inCell, a.rows.length]).toEqual([1000, 130, 24]);
    expect(a.priorPicks).toEqual({ gc: 106, ff: 24, lmcut: 0 });
    expect(a.rows.every((r) => r.rule === "gc" && r.prior === "ff")).toBe(true);
    expect(CURVE_BUDGETS.map((b) => cellCounts(a.rows, b)).map((c) => [c.rescued, c.lost])).toEqual(CURVE_FF7.rule);
    // the prior's choice: 12 solved under 250, 11 only between 250 and 375, 1 not by 375
    const band = (w: number | null) => (w === null ? 2 : w < 250 ? 0 : 1);
    expect([0, 1, 2].map((k) => a.rows.filter((r) => band(r.workPrior) === k).length)).toEqual([12, 11, 1]);
    const b = selectionCellLook(blocks6, p, 7, [...CURVE_BUDGETS], IMPROVED_CURVE_TEST, undefined, undefined, TRY3_THRESHOLD);
    expect([b.instances, b.inCell, b.rows.length]).toEqual([1000, 133, 17]);
    expect(b.priorPicks).toEqual({ gc: 116, ff: 17, lmcut: 0 });
    expect(CURVE_BUDGETS.map((x) => cellCounts(b.rows, x)).map((c) => [c.rescued, c.lost])).toEqual(CURVE_FF7.improved);
    expect([0, 1, 2].map((k) => b.rows.filter((r) => band(r.workPrior) === k).length)).toEqual([5, 10, 2]);
  });

  it("the three-way rule against the improved rule at 350 on seeds 11593–17642: 30 against 6 of 98 differing towers, below its 2.5% share", { timeout: 1500000 }, () => {
    expect([THREEWAY_BUDGET, ...THREEWAY_TEST]).toEqual([350, 11593, 17642]);
    const r = selectionThreeWay(blocks6, p);
    expect([r.threeOnly, r.improvedOnly, r.differ, r.instances]).toEqual([30, 6, 98, 6050]);
    expect(r.rule.threshold).toBe(TRY3_THRESHOLD);
    expect(signTestP(30, 6)).toBeLessThan(0.025);
    expect(IMPROVED_TESTS.find((x) => x.id === "threeway1")).toMatchObject({ rescued: 30, lost: 6, seeds: THREEWAY_TEST, budget: 350, kind: "preregistered" });
  });

  it("try 2 of the three-way rule at 375 on seeds 17643–21942: 19 against 3 of 68 differing towers, below its 2.5% share", { timeout: 1500000 }, () => {
    expect([THREEWAY2_BUDGET, ...THREEWAY2_TEST]).toEqual([375, 17643, 21942]);
    expect(THREEWAY2_TEST[0]).toBe(THREEWAY_TEST[1] + 1);
    const r = selectionThreeWay(blocks6, p, THREEWAY2_BUDGET, THREEWAY2_TEST);
    expect([r.threeOnly, r.improvedOnly, r.differ, r.instances]).toEqual([19, 3, 68, 4300]);
    expect(signTestP(19, 3)).toBeLessThan(0.025);
    expect(IMPROVED_TESTS.find((x) => x.id === "threeway2")).toMatchObject({ rescued: 19, lost: 3, seeds: THREEWAY2_TEST, budget: 375, kind: "preregistered" });
  });

  it("the three-way rule at 325 on seeds 23943–32892: 31 against 12 of 141 differing towers, below 5%", { timeout: 2400000 }, () => {
    expect([THREEWAY325_BUDGET, ...THREEWAY325_TEST]).toEqual([325, AWARE_TEST[1] + 1, AWARE_TEST[1] + 8950]);
    const r = selectionThreeWay(blocks6, p, THREEWAY325_BUDGET, THREEWAY325_TEST);
    expect([r.threeOnly, r.improvedOnly, r.differ, r.instances]).toEqual([31, 12, 141, 8950]);
    expect(signTestP(31, 12)).toBeLessThan(0.05);
    expect(IMPROVED_TESTS.find((x) => x.id === "threeway325")).toMatchObject({ rescued: 31, lost: 12, seeds: THREEWAY325_TEST, budget: 325, kind: "preregistered" });
  });

  it("the exploratory look on 9-block towers: the refitted rule has the improved rule's form, and deferring at h_FF = 7 turns from losing to winning at 350", { timeout: 900000 }, () => {
    const cfg = sizeLookCfg(blocks6);
    expect(cfg).toEqual({ ...regimeLarger(blocks6), blocks: 9 });
    expect(SIZE_LOOK_TEST).toEqual([32893, 33892]);
    const r = selectionSizeLook(cfg, p, SIZE_LOOK_BUDGETS);
    expect(r.rule).toMatchObject({ feature: "ff", threshold: 6.5, below: "ff", above: "gc" });
    expect([r.instances, r.deferTowers, r.differ]).toEqual([1000, 69, 46]);
    expect(r.ffCounts.find((x) => x.ff === 7)!.n).toBe(69);
    expect(r.rows).toEqual(SIZE_LOOK_ROWS);
    expect(r.byFF.map((b) => ({ budget: b.budget, cells: b.cells.map((c) => [c.ff, c.rescued, c.lost]) }))).toEqual(SIZE_LOOK_BYFF);
  });

  for (const [blocks, test, meta, rows, byFF] of [
    [10, SIZE10_TEST, SIZE10_META, SIZE10_ROWS, SIZE10_BYFF],
    [7, SIZE7_TEST, SIZE7_META, SIZE7_ROWS, SIZE7_BYFF],
  ] as const)
    it(`the exploratory look on ${blocks}-block towers, with the rule refitted and kept as fitted, as recorded`, { timeout: 1500000 }, () => {
      const r = selectionSizeLook(sizeCfg(blocks6, blocks), p, SIZE_LOOK_BUDGETS, [...test], [7], null);
      expect(r.cfg.blocks).toBe(blocks);
      expect(r.rule).toEqual(meta.rule);
      expect([r.instances, r.deferTowers, r.differ]).toEqual([meta.instances, meta.deferTowers, meta.differ]);
      expect(r.rows).toEqual(rows);
      expect(r.byFF.map((b) => ({ budget: b.budget, cells: b.cells.map((c) => [c.ff, c.rescued, c.lost]) }))).toEqual(byFF);
    });

  it("the planned test on 10-block towers at 500, seeds 39293–41492: 25 against 6 of 65 differing towers, below 5%", { timeout: 1800000 }, () => {
    expect([SIZE10_TEST_BUDGET, ...SIZE10_PLANNED]).toEqual([500, SIZE7_TEST[1] + 1, SIZE7_TEST[1] + 2200]);
    const r = selectionSizeLook(sizeCfg(blocks6, 10), p, [SIZE10_TEST_BUDGET], SIZE10_PLANNED, [7], null);
    expect(r.rule).toEqual(SIZE10_META.rule);
    expect([r.rows[0].threeOnly, r.rows[0].ruleOnly, r.differ, r.instances]).toEqual([25, 6, 65, 2200]);
    expect(signTestP(25, 6)).toBeLessThan(0.05);
    expect(IMPROVED_TESTS.find((x) => x.id === "size10")).toMatchObject({ rescued: 25, lost: 6, seeds: SIZE10_PLANNED, budget: 500, kind: "preregistered" });
  });

  it("the low-end pilot on 7-block towers, seeds 41493–42492: deferring at h_FF 1 to 6 against the refitted rule, as recorded", { timeout: 1500000 }, () => {
    expect([...LOWTAIL_TEST, ...LOWTAIL_DEFER]).toEqual([SIZE10_PLANNED[1] + 1, SIZE10_PLANNED[1] + 1000, 1, 2, 3, 4, 5, 6]);
    const r = selectionSizeLook(sizeCfg(blocks6, 7), p, SIZE_LOOK_BUDGETS, LOWTAIL_TEST, LOWTAIL_DEFER, null);
    expect(r.rule).toEqual(SIZE7_META.rule);
    expect([r.instances, r.deferTowers, r.differ]).toEqual([LOWTAIL_META.instances, LOWTAIL_META.deferTowers, LOWTAIL_META.differ]);
    expect(r.rows).toEqual(LOWTAIL_ROWS);
  });

  it("the planned low-end test on 7-block towers at 300, seeds 42493–43942: 15 against 3 of 180 differing towers, below 5%", { timeout: 1500000 }, () => {
    expect([LOWTAIL_TEST_BUDGET, ...LOWTAIL_PLANNED]).toEqual([300, LOWTAIL_TEST[1] + 1, LOWTAIL_TEST[1] + 1450]);
    const r = selectionSizeLook(sizeCfg(blocks6, 7), p, [LOWTAIL_TEST_BUDGET], LOWTAIL_PLANNED, LOWTAIL_DEFER, null);
    expect(r.rule).toEqual(SIZE7_META.rule);
    expect([r.rows[0].threeOnly, r.rows[0].ruleOnly, r.differ, r.instances, r.deferTowers]).toEqual([15, 3, 180, 1450, 495]);
    expect(r.rows[0].vsPrior).toEqual({ rescued: 14, lost: 17 });
    expect(signTestP(15, 3)).toBeLessThan(0.05);
    expect(IMPROVED_TESTS.find((x) => x.id === "lowtail7")).toMatchObject({ rescued: 15, lost: 3, seeds: LOWTAIL_PLANNED, budget: 300, kind: "preregistered" });
  });

  it("the bottom fifth of h_FF, read off training counts, takes every value up to the last one at or below the share", () => {
    expect(bottomShareSet([{ ff: 1, n: 4 }, { ff: 2, n: 5 }, { ff: 3, n: 5 }, { ff: 4, n: 9 }, { ff: 5, n: 23 }, { ff: 6, n: 134 }])).toEqual([1, 2, 3, 4]);
    // exactly 20% is kept; the order of the counts does not matter
    expect(bottomShareSet([{ ff: 9, n: 8 }, { ff: 3, n: 2 }])).toEqual([3]);
    expect(bottomShareSet([{ ff: 3, n: 3 }, { ff: 9, n: 7 }])).toEqual([]);
    expect([ownDeferSet(7), ownDeferSet(9)]).toEqual([LOWTAIL_DEFER, [7]]);
    expect(sizeConfigOf(blocks6, 8)).toEqual(regimeLarger(blocks6));
  });

  for (const look of BOTTOM_LOOK_ROWS)
    it(`the bottom-fifth look on ${look.blocks}-block towers, seeds 43943–44442, as recorded`, { timeout: 1500000 }, () => {
      expect(BOTTOM_LOOK_TEST).toEqual([LOWTAIL_PLANNED[1] + 1, LOWTAIL_PLANNED[1] + 500]);
      const r = bottomShareLook(blocks6, p, look.blocks);
      expect(r.instances).toBe(look.instances);
      expect(r.sets).toEqual(look.sets);
    });

  it("the low-end pilot split by h_FF: each value alone, as recorded, adding up to the pilot's rows", { timeout: 1500000 }, () => {
    const r = selectionDeferSets(sizeCfg(blocks6, 7), p, SIZE_LOOK_BUDGETS, LOWTAIL_TEST, LOWTAIL_DEFER.map((f) => ({ name: `ff${f}`, defer: [f] })), null);
    expect(r.sets.map((x) => ({ ff: x.defer[0], deferTowers: x.deferTowers, differ: x.differ, rows: x.rows.map((y) => [y.threeOnly, y.ruleOnly]) }))).toEqual(LOWTAIL_BYFF);
    // each tower's choice changes only at its own h_FF, so the values add up to the pilot
    expect(SIZE_LOOK_BUDGETS.map((_, i) => LOWTAIL_BYFF.reduce((a, x) => [a[0] + x.rows[i][0], a[1] + x.rows[i][1]], [0, 0]))).toEqual(LOWTAIL_ROWS.map((x) => [x.threeOnly, x.ruleOnly]));
    expect([LOWTAIL_BYFF.reduce((a, x) => a + x.deferTowers, 0), LOWTAIL_BYFF.reduce((a, x) => a + x.differ, 0)]).toEqual([LOWTAIL_META.deferTowers, LOWTAIL_META.differ]);
  });

  for (const look of FITTED_LOOK_ROWS)
    it(`the deferral set fitted on ${look.blocks}-block training seeds, and its look on seeds 44443–44942, as recorded`, { timeout: 1500000 }, () => {
      expect(FITTED_LOOK_TEST).toEqual([BOTTOM_LOOK_TEST[1] + 1, BOTTOM_LOOK_TEST[1] + 500]);
      const f = fittedDeferSet(blocks6, p, look.blocks);
      expect(f.cells.map((c) => [c.ff, c.rescued, c.lost])).toEqual(FITTED_TRAIN_CELLS.find((x) => x.blocks === look.blocks)!.cells);
      expect(f.defer).toEqual(look.sets[0].defer);
      const r = fittedSetLook(blocks6, p, look.blocks);
      expect(r.instances).toBe(look.instances);
      expect(r.sets).toEqual(look.sets);
    });

  it("the growth look's recorded data agrees with the 180-seed fit and look, and its seeds follow the fitted look's", () => {
    expect(GROWTH_TEST).toEqual([FITTED_LOOK_TEST[1] + 1, FITTED_LOOK_TEST[1] + 500]);
    expect(GROWTH_TRAINS).toEqual(GROWTH_ROWS.map((g) => g.train));
    const g180 = GROWTH_ROWS.find((g) => g.train === 180)!;
    expect(g180.cells).toEqual(FITTED_TRAIN_CELLS.find((x) => x.blocks === 10)!.cells);
    expect(g180.defer).toEqual(FITTED_LOOK_ROWS.find((l) => l.blocks === 10)!.sets[0].defer);
    expect(g180.rule).toEqual(SIZE10_META.rule);
    // h_FF = 7 is fitted in at every size, and its training evidence grows
    expect(GROWTH_ROWS.map((g) => g.defer.includes(7))).toEqual([true, true, true]);
    expect(GROWTH_ROWS.map((g) => g.cells.find((c) => c[0] === 7)!.slice(1))).toEqual([[0, 4], [1, 6], [3, 8]]);
    // the fitted set is read the same way at every size: defer wherever the rule lost more than it rescued
    for (const g of GROWTH_ROWS) expect(g.defer).toEqual(g.cells.filter((c) => c[2] > c[1]).map((c) => c[0]));
    // the tested set's towers are the same fresh seeds at every size, so its h_FF = 7 towers never change
    expect(new Set(GROWTH_ROWS.map((g) => g.sets[1].deferTowers))).toEqual(new Set([15]));
  });

  it("the fitted set refitted on 180, 500 and 1,000 training seeds of 10-block towers, and its look on seeds 44943–45442, as recorded", { timeout: 3000000 }, () => {
    const r = fittedGrowthLook(blocks6, p, 10);
    expect(r.instances).toBe(GROWTH_TEST[1] - GROWTH_TEST[0] + 1);
    expect(r.rows.map((x) => ({ ...x, cells: x.cells.map((c) => [c.ff, c.rescued, c.lost]) }))).toEqual(GROWTH_ROWS);
  });

  it("the fixed-rule growth look's recorded data: one rule throughout, the same 180-seed set as before, and seeds after the growth look's", () => {
    expect(FIXED_RULE_TEST).toEqual([GROWTH_TEST[1] + 1, GROWTH_TEST[1] + 500]);
    expect(FIXED_RULE_ROWS.map((g) => g.train)).toEqual(GROWTH_TRAINS);
    for (const g of FIXED_RULE_ROWS) expect(g.rule).toEqual(SIZE10_META.rule);
    // with 180 training seeds nothing differs from the growth look's first row but the fresh towers
    expect([FIXED_RULE_ROWS[0].defer, FIXED_RULE_ROWS[0].cells]).toEqual([GROWTH_ROWS[0].defer, GROWTH_ROWS[0].cells]);
    for (const g of FIXED_RULE_ROWS) expect(g.defer).toEqual(g.cells.filter((c) => c[2] > c[1]).map((c) => c[0]));
    // the tested set's result cannot depend on the training size when the rule is fixed
    expect(new Set(FIXED_RULE_ROWS.map((g) => JSON.stringify(g.sets[1])))).toHaveProperty("size", 1);
  });

  it("the fitted set refitted on 180, 500 and 1,000 training seeds with the rule held at its 180-seed fit, on seeds 45443–45942, as recorded", { timeout: 3000000 }, () => {
    const r = fixedRuleGrowthLook(blocks6, p, 10);
    expect(r.instances).toBe(FIXED_RULE_TEST[1] - FIXED_RULE_TEST[0] + 1);
    expect(r.rows.map((x) => ({ ...x, cells: x.cells.map((c) => [c.ff, c.rescued, c.lost]) }))).toEqual(FIXED_RULE_ROWS);
  });

  it("the replayed tests' recorded orders agree with the recorded counts, and the fixed-rule split adds up to the look", () => {
    const alias: Record<string, string> = { threeway: "threeway1" };
    for (const r of RUNS_ROWS) {
      const rec = IMPROVED_TESTS.find((x) => x.id === (alias[r.id] ?? r.id))!;
      expect([r.won, r.lost]).toEqual([rec.rescued, rec.lost]);
      expect([[...r.order].filter((c) => c === "+").length, [...r.order].filter((c) => c === "-").length]).toEqual([r.won, r.lost]);
      expect(ORDER_TESTS[r.id].test).toEqual(rec.seeds);
      expect([ORDER_TESTS[r.id].blocks, ORDER_TESTS[r.id].budget]).toEqual([r.blocks, r.budget]);
    }
    // each tower's choice changes only at its own h_FF, so the split adds up to the 1,000-seed set [4–7] and h_FF 7 alone is the tested set
    const g = FIXED_RULE_ROWS.find((x) => x.train === 1000)!;
    expect(g.defer).toEqual(FIXED_BYFF.map((x) => x.ff));
    expect([0, 1, 2].map((i) => FIXED_BYFF.reduce((a, x) => [a[0] + x.rows[i][0], a[1] + x.rows[i][1]], [0, 0]))).toEqual(g.sets[0].rows.map((r) => [r.threeOnly, r.ruleOnly]));
    expect(FIXED_BYFF.find((x) => x.ff === 7)!.rows).toEqual(g.sets[1].rows.map((r) => [r.threeOnly, r.ruleOnly]));
    expect(FIXED_BYFF.reduce((a, x) => a + x.deferTowers, 0)).toBe(g.sets[0].deferTowers);
  });

  it("the six windows follow the fixed-rule look's seeds, and the tested set's towers lie inside the fitted set's", () => {
    expect(WINDOW_ROWS.map((w) => w.seeds)).toEqual(Array.from({ length: WINDOW_COUNT }, (_, w): [number, number] => [WINDOW_START + WINDOW_SIZE * w, WINDOW_START + WINDOW_SIZE * (w + 1) - 1]));
    expect(WINDOW_START).toBe(FIXED_RULE_TEST[1] + 1);
    for (const w of WINDOW_ROWS) {
      expect(w.fitted.deferTowers).toBeGreaterThan(w.own.deferTowers);
      for (const r of [...w.own.rows, ...w.fitted.rows]) expect(r[0] + r[1]).toBeLessThanOrEqual(WINDOW_SIZE);
    }
  });

  for (const w of [0, 4])
    it(`window ${w + 1} of fresh 10-block towers scored again: the tested and fitted sets against the 180-seed rule, as recorded`, { timeout: 1500000 }, () => {
      expect(windowLook(blocks6, p, w)).toEqual(WINDOW_ROWS[w]);
    });

  for (const id of ["lowtail7", "size10", "size450"])
    it(`the ${id} planned test replayed tower by tower: the same counts, and the order the runs test reads`, { timeout: 3000000 }, () => {
      expect(plannedTestOrder(blocks6, p, id)).toEqual(RUNS_ROWS.find((r) => r.id === id));
    });

  it("h_FF at the start, counted on each size's look seeds, matches the recorded counts and each look's h_FF = 7 towers", { timeout: 600000 }, () => {
    const seedsOf: Record<number, [number, number]> = { 7: SIZE7_TEST, 8: IMPROVED_CURVE_TEST, 9: SIZE_LOOK_TEST, 10: SIZE10_TEST };
    for (const { blocks, counts } of SIZE_FF_COUNTS) {
      const got = startFFCounts(blocks === 8 ? regimeLarger(blocks6) : sizeCfg(blocks6, blocks), seedsOf[blocks]);
      expect(got.map((c) => [c.ff, c.n])).toEqual(counts);
    }
    expect([7, 10].map((b) => SIZE_FF_COUNTS.find((x) => x.blocks === b)!.counts.find((c) => c[0] === 7)![1])).toEqual([SIZE7_META.deferTowers, SIZE10_META.deferTowers]);
    expect(SIZE_FF_COUNTS.find((x) => x.blocks === 9)!.counts.find((c) => c[0] === 7)![1]).toBe(69);
  });

  it("the size looks' seeds follow one another without overlap", () => {
    expect([SIZE10_TEST[0], SIZE7_TEST[0]]).toEqual([DEFER_LOOK_TEST[1] + 1, SIZE10_TEST[1] + 1]);
    expect([SIZE10_TEST[1] - SIZE10_TEST[0], SIZE7_TEST[1] - SIZE7_TEST[0]]).toEqual([999, 999]);
  });

  it("the exploratory pilot on 9-block towers, seeds 36293–37292: deferring at h_FF 7 and 8 against 7 alone, as recorded", { timeout: 1500000 }, () => {
    expect([...DEFER_LOOK_TEST, ...DEFER_LOOK_BUDGETS]).toEqual([SIZE_TEST[1] + 1, SIZE_TEST[1] + 1000, 400, 450, 500]);
    const r = selectionDeferLook(sizeLookCfg(blocks6), p);
    expect([r.instances, r.addedTowers, r.differ]).toEqual([1000, 103, 30]);
    expect(r.rows).toEqual(DEFER_LOOK_ROWS);
    expect(r.rule).toMatchObject({ feature: "ff", threshold: 6.5, below: "ff", above: "gc" });
  });

  it("the planned test on 9-block towers at 450, seeds 33893–36292: 33 against 6 of 107 differing towers, below 5%", { timeout: 1500000 }, () => {
    expect([SIZE_TEST_BUDGET, ...SIZE_TEST]).toEqual([450, SIZE_LOOK_TEST[1] + 1, SIZE_LOOK_TEST[1] + 2400]);
    const r = selectionSizeLook(sizeLookCfg(blocks6), p, [SIZE_TEST_BUDGET], SIZE_TEST);
    expect([r.rows[0].threeOnly, r.rows[0].ruleOnly, r.differ, r.instances]).toEqual([33, 6, 107, 2400]);
    expect(signTestP(33, 6)).toBeLessThan(0.05);
    expect(IMPROVED_TESTS.find((x) => x.id === "size450")).toMatchObject({ rescued: 33, lost: 6, seeds: SIZE_TEST, budget: 450, kind: "preregistered" });
  });

  it("the budget-aware rule's estimate on seeds 21943–23942 reproduces AWARE_ROWS, and agrees with the improved rule up to 300", { timeout: 900000 }, () => {
    expect(AWARE_TEST).toEqual([THREEWAY2_TEST[1] + 1, THREEWAY2_TEST[1] + 2000]);
    const r = selectionBudgetAware(blocks6, p);
    expect(r.instances).toBe(2000);
    expect(r.rows).toEqual(AWARE_ROWS);
    for (const row of r.rows.filter((x) => x.budget <= 300)) expect([row.differ, row.rescued, row.lost]).toEqual([0, row.improved.rescued, row.improved.lost]);
  });

  it("try 2 of the second budget at 350 on seeds 11193–11592: 18 against 2, below its 2.5% share", { timeout: 600000 }, () => {
    expect([IMPROVED4_BUDGET, ...IMPROVED4_TEST]).toEqual([350, 11193, 11592]);
    const r = selectionAtBudget(blocks6, p, IMPROVED4_BUDGET, IMPROVED4_TEST, undefined, undefined, TRY3_THRESHOLD);
    expect([r.selOnly, r.priorOnly, r.instances]).toEqual([18, 2, 400]);
    expect(signTestP(18, 2)).toBeLessThan(0.025);
    expect(IMPROVED_TESTS.find((x) => x.id === "improved4")).toMatchObject({ rescued: 18, lost: 2, seeds: IMPROVED4_TEST, budget: 350, kind: "preregistered" });
  });

  it("the improved rule's estimation curve on seeds 9843–10842 matches the recorded rows; below its split it loses only once (at budget 250), and h_FF = 7 still turns", { timeout: 900000 }, () => {
    expect(IMPROVED_CURVE_TEST).toEqual([9843, 10842]);
    const r = selectionBudgetBoundary(blocks6, p, CURVE_BUDGETS, undefined, IMPROVED_CURVE_TEST, undefined, TRY3_THRESHOLD);
    expect(r.rule.threshold).toBe(TRY3_THRESHOLD);
    expect(r.instances).toBe(1000);
    expect(r.rows.map((x) => ({ budget: x.budget, rescued: x.selOnly, lost: x.priorOnly }))).toEqual(IMPROVED_CURVE_ROWS);
    for (const row of r.rows) expect([row.byFF!.reduce((a, c) => a + c.rescued, 0), row.byFF!.reduce((a, c) => a + c.lost, 0)]).toEqual([row.selOnly, row.priorOnly]);
    // below the improved split (h_FF ≤ 6): one loss in all, at budget 250 (h_FF = 5); rescues there hold at 46 to 49
    const below = r.rows.map((row) => row.byFF!.filter((c) => c.ff <= TRY3_THRESHOLD));
    expect(below.map((cells) => cells.reduce((a, c) => a + c.lost, 0))).toEqual([1, 0, 0, 0, 0]);
    expect(below.map((cells) => cells.reduce((a, c) => a + c.rescued, 0))).toEqual([49, 47, 49, 49, 46]);
    const at7 = r.rows.map((row) => row.byFF!.find((c) => c.ff === 7)!);
    expect([at7[0].rescued, at7[0].lost, at7[4].rescued, at7[4].lost]).toEqual([3, 3, 1, 10]);
    // nine h_FF cells with disagreements at 250, the choice meta-reasoning-20 picks from
    expect(r.rows[0].byFF!.map((c) => c.ff)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 12]);
    // every row's share stays above the original rule's on the earlier curve
    r.rows.forEach((x, i) => expect(x.selOnly / (x.selOnly + x.priorOnly)).toBeGreaterThan(CURVE_ROWS[i].rescued / (CURVE_ROWS[i].rescued + CURVE_ROWS[i].lost)));
  });
});

describe("the sequential next replication", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("from seed 1381 the same rule wins 8 disagreements in a row and Wald's test stops for an effect at seed 1532", { timeout: 600000 }, () => {
    const r = sequentialReplication(blocks6, p, 40 / 54, 37);
    expect(SEQUENTIAL_START).toBe(1381);
    expect(r.rule).toEqual({ feature: "ff", threshold: 5.5, below: "ff", above: "gc" });
    expect([r.decision, r.rescues, r.losses, r.start, r.last, r.seeds]).toEqual(["effect", 8, 0, 1381, 1532, 152]);
    expect(r.looks).toEqual(Array(8).fill(1));
    // the same looks through the batch test agree, and a cap below 8 leaves it undecided
    expect(sequentialSignTest(r.looks, 40 / 54)).toMatchObject({ decision: "effect", stoppedAt: 8 });
    expect(sequentialReplication(blocks6, p, 40 / 54, 5).decision).toBe("undecided");
  });
});

describe("where the selection effect ends, and reconsidering on top of it", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("a fixed search solves within a smaller budget exactly when it finished below it", { timeout: 300000 }, () => {
    const big = regimeLarger(blocks6);
    for (let seed = 361; seed <= 370; seed++) {
      const top = measureMembers(big, seed, { ...p, budget: 1000 });
      for (const b of [250, 500]) {
        const direct = measureMembers(big, seed, { ...p, budget: b });
        if (!top || !direct) continue;
        for (const x of MEMBERS) expect(direct.solved[x], `${seed} ${x} ${b}`).toBe(top.solved[x] && top.total![x] < b);
      }
    }
  });

  it("the rule fixed for the powered test stops paying right after 250", { timeout: 600000 }, () => {
    const r = selectionBudgetBoundary(blocks6, p);
    const only = r.rows.map((x) => `${x.budget}:${x.selOnly}/${x.priorOnly}`);
    expect(only).toEqual(["250:14/3", "375:7/4", "500:8/4", "750:5/4", "1000:3/3"]);
    // the 250 row is the powered test itself
    expect(r.rows[0].rescuable).toBe(54);
    expect(signTestP(7, 4)).toBeGreaterThan(0.05);
  });

  it("in the other domains: nothing to rescue on the robot, and a constant rule (always goal count) on road", { timeout: 600000 }, () => {
    const [robot, road] = selectionDomains(blocks6, p);
    expect(robot.cfg.domain).toBe("gripper");
    expect([robot.selOnly, robot.priorOnly, robot.rescuable, robot.failedPrior]).toEqual([0, 0, 0, 0]);
    expect(road.rule.below).toBe("gc");
    expect(road.rule.above).toBe("gc");
    expect([road.selOnly, road.priorOnly, road.rescuable, road.failedRule, road.failedPrior]).toEqual([27, 0, 27, 387, 414]);
  });

  it("on road at 250: pricing failures only narrows the gap to always goal count, no splitting rule beats it, and nothing is left to rescue", { timeout: 600000 }, () => {
    const r = roadSelection(blocks6, p);
    expect(r.priced.map((x) => `${x.k}:${x.gcOnly}/${x.priorOnly}`)).toEqual(["1:27/0", "2:23/0", "5:23/0", "10:23/0"]);
    expect(r.priced[0].picks.gc).toBeLessThan(r.priced[1].picks.gc);
    expect(r.split.rule.below).not.toBe(r.split.rule.above);
    expect(r.split.trainTotal).toBeGreaterThanOrEqual(r.split.constTotal);
    expect([r.split.splitOnly, r.split.gcOnly]).toEqual([0, 1]);
    expect(r.headroom).toBe(0);
  });

  it("the priced prior equals the usual prior at k = 1", () => {
    const ms = [
      { seed: 1, feature: 0, h0: { gc: 4, ff: 2, lmcut: 3 }, ratio: { gc: 10, ff: 125, lmcut: 20 }, solved: { gc: true, ff: false, lmcut: true }, total: { gc: 40, ff: 250, lmcut: 60 } },
    ];
    expect(pricedPrior(ms, 250, 1)).toEqual({ gc: 10, ff: 125, lmcut: 20 });
    expect(pricedPrior(ms, 250, 2)).toEqual({ gc: 10, ff: 250, lmcut: 20 });
  });

  it("reconsidering loses at 250 and trades spend for rescues at 1,000", { timeout: 600000 }, () => {
    const r = selectionReconsider(blocks6, p);
    const at = (b: number) => r.rows.find((x) => x.budget === b)!;
    expect([at(250).recOnly, at(250).aloneOnly]).toEqual([3, 50]);
    expect([at(1000).recOnly, at(1000).aloneOnly]).toEqual([34, 22]);
    expect(at(250).diffBoot!.lo).toBeGreaterThan(0);
    expect(at(1000).diffBoot!.lo).toBeGreaterThan(0);
    expect(signTestP(34, 22)).toBeGreaterThan(0.05);
    expect(at(1000).reconsider.switches).toBeGreaterThan(0);
    // priced: at 1,000 reconsidering pays once a failure costs about 2.4 budgets; at 250 it never does (it fails more)
    expect(breakEvenPrice(at(1000).reconsider, at(1000).alone, r.instances, 1000)).toBeCloseTo(1 + ((at(1000).reconsider.mean - at(1000).alone.mean) * 420) / (1000 * 12), 9);
    expect(breakEvenPrice(at(1000).reconsider, at(1000).alone, r.instances, 1000)!).toBeGreaterThan(2);
    expect(breakEvenPrice(at(1000).reconsider, at(1000).alone, r.instances, 1000)!).toBeLessThan(3);
    expect(breakEvenPrice(at(250).reconsider, at(250).alone, r.instances, 250)).toBeNull();
  });
});

describe("the sequential sign test", () => {
  it("moves by log(2·p1) per rescue and log(2·(1 − p1)) per loss, ignores ties, and stops at Wald's bounds", () => {
    // p1 = 6/7: each rescue adds log(12/7) ≈ 0.539, and log(16) ≈ 2.773 needs 6 rescues in a row
    const six = [0, 1, 1, 0, 1, 1, 1, 1, 1] as const;
    expect(sequentialSignTest(six, 6 / 7)).toMatchObject({ decision: "effect", stoppedAt: 8, rescues: 6, losses: 0 });
    // each loss adds log(2/7) ≈ −1.253; log(0.2/0.95) ≈ −1.558 is passed by the second loss
    expect(sequentialSignTest([-1, 0, -1, 1], 6 / 7)).toMatchObject({ decision: "none", stoppedAt: 3, losses: 2 });
    expect(sequentialSignTest([1, -1, 1, -1], 6 / 7).decision).toBe("undecided");
    expect(peekingStop([1, 1, 1, 1, 1])).toBeNull();
    expect(peekingStop([1, 1, 1, 1, 1, 0, 1])).toBe(7);
  });

  it("keeps its error rates near alpha and beta and uses about half the instances, while peeking inflates false alarms", () => {
    const none = sequentialOperating(420, 3.5 / 180, 3.5 / 180, 6 / 7, 2000, 1);
    const eff = sequentialOperating(420, 6 / 180, 1 / 180, 6 / 7, 2000, 2);
    expect(none.effect).toBeLessThanOrEqual(0.05);
    expect(none.peeking).toBeGreaterThan(2 * none.fixed);
    expect(eff.effect).toBeGreaterThan(0.75);
    expect(eff.meanStop).toBeLessThan(0.6 * 420);
    expect(none.effect + none.none + none.undecided).toBeCloseTo(1, 12);
  });
});

describe("the power of the paired sign test", () => {
  it("matches hand cases", () => {
    // every instance a rescue: n = 6 gives p = 2/64 < 0.05, n = 5 gives 2/32 > 0.05
    expect(signTestPower(6, 1, 0)).toBeCloseTo(1, 12);
    expect(signTestPower(5, 1, 0)).toBe(0);
    // half the instances rescues, none lost: clear only when all 6 are rescues, 1/64
    expect(signTestPower(6, 0.5, 0)).toBeCloseTo(1 / 64, 12);
    // no effect, or losses ahead: never "rescues ahead and clear" more than alpha/2 of the time
    expect(signTestPower(200, 0, 0.1)).toBe(0);
    expect(signTestPower(200, 0.05, 0.05)).toBeLessThan(0.025);
    expect(seedsForPower(0.02, 0.02)).toBeNull();
  });

  it("agrees with a seeded simulation of the same test", () => {
    const rng = mulberry32(5);
    const n = 180, r = 6 / 180, l = 1 / 180, sims = 4000;
    let hits = 0;
    for (let k = 0; k < sims; k++) {
      let a = 0, b = 0;
      for (let i = 0; i < n; i++) {
        const u = rng();
        if (u < r) a++;
        else if (u < r + l) b++;
      }
      if (a > b && signTestP(a, b) < 0.05) hits++;
    }
    expect(Math.abs(hits / sims - signTestPower(n, r, l))).toBeLessThan(0.025);
  });

  it("power grows with the number of instances (allowing for the saw-tooth of a discrete test)", () => {
    const at = (n: number) => signTestPower(n, 6 / 180, 1 / 180);
    expect(at(90)).toBeLessThan(at(180));
    expect(at(180)).toBeLessThan(at(420));
    expect(at(420)).toBeGreaterThanOrEqual(0.8);
  });
});

describe("splitting effort from the start", () => {
  const p = { ...DEFAULT_PORTFOLIO, unit: "work" as const, budget: 500, metaCost: 5, switchCost: 25 };

  it("a 10% split never fails at 1,000 but spends more; at 250 every split loses; training spend always picks no split", { timeout: 600000 }, () => {
    const cells = selectionSplitStartCells(blocks6, p);
    const at = (b: number) => cells.find((c) => c.budget === b)!;
    const pt = (b: number, sh: number | "chosen" | "prior") => at(b).points.find((x) => x.share === sh)!;
    expect([at(250).priorFailed, at(1000).priorFailed]).toEqual([76, 4]);
    expect([pt(1000, 0.1).failed, pt(1000, 0).failed]).toEqual([0, 9]);
    expect(pt(1000, 0.1).mean).toBeGreaterThan(pt(1000, 0).mean);
    for (const sh of [0.1, 0.25, 0.5]) expect(pt(250, sh).priorOnly).toBeGreaterThan(pt(250, sh).selOnly);
    for (const b of [250, 1000]) expect(pt(b, "chosen").shares).toEqual([0, 0, 0, 0, 0]);
    // the prior's own row agrees with the failure count derived from selection alone
    for (const b of [250, 1000]) expect(pt(b, "prior").failed).toBe(at(b).priorFailed);
    // priced: the 10% split at 1,000 breaks even with the prior's choice at about 2.5 budgets per failure; at 250 never
    expect(round(breakEvenPrice(pt(1000, 0.1), pt(1000, "prior"), 180, 1000)!, 1)).toBe(2.5);
    expect(breakEvenPrice(pt(250, 0.1), pt(250, "prior"), 180, 250)).toBeNull();
  });

  it("failure pricing: k = 1 leaves the mean alone, each extra budget adds the failure share, and break-even matches", () => {
    const a = { mean: 300, failed: 0 },
      b = { mean: 280, failed: 4 };
    expect(pricedMean(b, 100, 1000, 1)).toBe(280);
    expect(pricedMean(b, 100, 1000, 3)).toBe(280 + 80);
    const k = breakEvenPrice(a, b, 100, 1000)!;
    expect(k).toBeCloseTo(1.5, 12);
    expect(pricedMean(a, 100, 1000, k)).toBeCloseTo(pricedMean(b, 100, 1000, k), 9);
    expect(breakEvenPrice(b, a, 100, 1000)).toBeNull();
  });

  it("a fixed split charges one switch and gives the runner-up about its share of the expansions", () => {
    const r = runPortfolio(instance(5), "learned", { ...p, budget: 400, switchAfter: Infinity, startWith: ["gc", "ff"], fixedSplit: 0.25 });
    expect(r.switches).toBe(1);
    expect(r.share.lmcut).toBe(0);
    if (!r.solved || r.share.gc + r.share.ff > 20) expect(r.share.ff / (r.share.gc + r.share.ff)).toBeCloseTo(0.25, 1);
  });
});
