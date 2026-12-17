import { describe, expect, it } from "vitest";
import { DEFAULT_PORTFOLIO, MEMBERS, ResumableSearch, portfolioBatch, runPortfolio } from "@/lib/algorithms/portfolio";
import { leagueInstance, type LeagueInstanceConfig } from "@/lib/algorithms/league";
import { groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { plan, planCost, simulatePlan, satisfiesGoal } from "@/lib/algorithms/planning";
import { runJob } from "@/lib/simulation/metaJobs";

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
      for (const c of ["fixed", "round-robin", "meta"] as const)
        for (const params of [DEFAULT_PORTFOLIO, { ...DEFAULT_PORTFOLIO, budget: 60, metaEvery: 3, metaCost: 2, switchCost: 7, stagnation: 4 }]) {
          const r = runPortfolio(instance(seed), c, params);
          expect(r.total).toBe(r.expansions + params.metaCost * r.evaluations + params.switchCost * r.switches);
          expect(r.total).toBeLessThanOrEqual(params.budget);
          expect(r.expansions).toBe(MEMBERS.reduce((a, m) => a + r.share[m], 0));
          if (c !== "meta") expect(r.overhead).toBe(0);
        }
  });

  it("round-robin shares stay within one slice of each other while all members are live", () => {
    const r = runPortfolio(instance(7), "round-robin", { ...DEFAULT_PORTFOLIO, slice: 5, budget: 31 });
    const shares = MEMBERS.map((m) => r.share[m]);
    expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(5);
  });

  it("30 seeded 6-block instances, B = 200: the fixed goal-count search misses one; both portfolios solve all 30, and round-robin needs less work than the meta-controller", () => {
    const r = portfolioBatch(blocks6, seeds, { ...DEFAULT_PORTFOLIO, budget: 200 });
    const by = Object.fromEntries(r.summary.map((s) => [s.controller, s]));
    expect(by.fixed.solved).toBe(29);
    expect(by["round-robin"].solved).toBe(30);
    expect(by.meta.solved).toBe(30);
    expect(by["round-robin"].meanTotalCommon!).toBeLessThan(by.meta.meanTotalCommon!);
    expect(by.meta.meanOverhead).toBeGreaterThan(0);
    expect(r.memberAlone).toEqual({ gc: 29, ff: 30, lmcut: 30 });
    // identical seeds give identical results
    expect(portfolioBatch(blocks6, seeds.slice(0, 5), { ...DEFAULT_PORTFOLIO, budget: 200 }).rows).toEqual(r.rows.filter((x) => x.seed <= 5));
  });

  it("meta-reasoning can lose: expensive, frequent evaluation solves fewer instances than the fixed h_FF search", () => {
    const params = { ...DEFAULT_PORTFOLIO, budget: 100, fixedMember: "ff" as const, metaEvery: 1, metaCost: 3 };
    const r = portfolioBatch({ ...blocks6, blocks: 7 }, seeds.slice(0, 10), params);
    const by = Object.fromEntries(r.summary.map((s) => [s.controller, s]));
    expect(by.meta.solved).toBeLessThan(by.fixed.solved);
  });

  it("runs as a meta-reasoning worker job", () => {
    const r = runJob({ kind: "portfolio", cfg: { ...blocks6, blocks: 4 }, seeds: [1, 2], params: DEFAULT_PORTFOLIO });
    expect(r.kind).toBe("portfolio");
    if (r.kind === "portfolio") expect(r.report.rows).toHaveLength(6);
  });
});
