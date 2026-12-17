import { describe, expect, it } from "vitest";
import { boundHolds, buildSchemaDomain, isWeighted, runPlanJob, type SchemaConfig } from "@/lib/simulation/planJobs";
import { QUESTIONS } from "@/data/questions/bank";
import { liftedMutexLevel, liftedPlan } from "@/lib/algorithms/schemas";
import { satisfiesGoal, simulatePlan } from "@/lib/algorithms/planning";

const tower4: SchemaConfig = { domain: "blocks", blocks: 4, balls: 4, locations: 8, trucks: 2, packages: 3 };
const road6: SchemaConfig = { domain: "road", blocks: 6, balls: 4, locations: 6, trucks: 2, packages: 3 };

describe("schema planning jobs (what the background worker runs)", () => {
  it("rebuild the same domain from plain data, so results match a direct call", () => {
    const d = buildSchemaDomain(road6);
    const r = runPlanJob({ kind: "plan", cfg: road6, mode: "lifted", strategy: "astar-hff", cap: 2000, ffRule: "ff" });
    if (r.kind !== "plan") throw new Error("wrong kind");
    expect(r.run.plan!.map((a) => a.name)).toEqual(liftedPlan(d, "astar-hff", 2000, "ff").plan!.map((a) => a.name));
    expect(satisfiesGoal(new Set(simulatePlan(d.init, r.run.plan!).at(-1)), d.goal)).toBe(true);
    expect(r.run.ms).toBeGreaterThanOrEqual(0);
  });

  it("ground and lifted runs of the same optimal strategy give plans of equal length", () => {
    const g = runPlanJob({ kind: "plan", cfg: tower4, mode: "ground", strategy: "astar-hmax", cap: 2000, ffRule: "first" });
    const l = runPlanJob({ kind: "plan", cfg: tower4, mode: "lifted", strategy: "astar-hmax", cap: 2000, ffRule: "first" });
    if (g.kind !== "plan" || l.kind !== "plan") throw new Error("wrong kind");
    expect(g.run.plan!.length).toBe(4);
    expect(l.run.plan!.length).toBe(4);
    expect(g.run.work).toBe(g.run.expanded * g.run.instantiated);
  });

  it("compute the GraphPlan level and the accuracy report", () => {
    const lv = runPlanJob({ kind: "level", cfg: tower4 });
    if (lv.kind !== "level") throw new Error("wrong kind");
    expect(lv.level).toBe(liftedMutexLevel(buildSchemaDomain(tower4), buildSchemaDomain(tower4).init));
    expect(lv.mutex).toBeGreaterThan(0);
    const acc = runPlanJob({ kind: "accuracy", cfg: tower4, withLevel: true, maxExpanded: 2000 });
    if (acc.kind !== "accuracy") throw new Error("wrong kind");
    expect(acc.report.plan!.length).toBe(4);
    expect(acc.report.rows[0]).toMatchObject({ step: 0, remaining: 4, hffFirst: 5, hffFF: 4 });
  });

  it("report a truncated search without a ground truth", () => {
    const acc = runPlanJob({ kind: "accuracy", cfg: road6, withLevel: false, maxExpanded: 3 });
    if (acc.kind !== "accuracy") throw new Error("wrong kind");
    expect(acc.report.plan).toBeNull();
    expect(acc.report.truncated).toBe(true);
    expect(acc.report.rows).toEqual([]);
  });
});

describe("weighted A* (f = g + w·h)", () => {
  const road8: SchemaConfig = { ...road6, locations: 8 };
  it.each([1.5, 2, 3, 5])("with admissible h_max returns a valid plan within w × optimal, ground and lifted (w = %s)", (w) => {
    for (const mode of ["ground", "lifted"] as const) {
      const r = runPlanJob({ kind: "plan", cfg: road6, mode, strategy: "astar-hmax", cap: 20000, ffRule: "first", weight: w });
      if (r.kind !== "plan") throw new Error("wrong kind");
      const d = buildSchemaDomain(road6);
      expect(satisfiesGoal(new Set(simulatePlan(d.init, r.run.plan!).at(-1)), d.goal)).toBe(true);
      expect(r.run.baseline!.plan).toBe(11);
      expect(boundHolds(r.run.plan!.length, 11, w)).toBe(true);
    }
  });

  it("trades plan length for expansions on road 6/2/3: w = 3 keeps 11 actions with far fewer expansions, w = 5 returns 15", () => {
    const run = (w: number) => {
      const r = runPlanJob({ kind: "plan", cfg: road6, mode: "ground", strategy: "astar-hmax", cap: 20000, ffRule: "first", weight: w });
      if (r.kind !== "plan") throw new Error("wrong kind");
      return r.run;
    };
    const plain = run(1);
    expect(plain.baseline).toBeUndefined();
    const w3 = run(3);
    expect(w3.plan!.length).toBe(11);
    expect(w3.expanded).toBeLessThan(plain.expanded / 4);
    expect(run(5).plan!.length).toBe(15);
  });

  it("a larger weight does not always mean less search: on road 8/2/3, w = 5 expands more than w = 3 (planning-17)", () => {
    const run = (w: number) => {
      const r = runPlanJob({ kind: "plan", cfg: road8, mode: "ground", strategy: "astar-hmax", cap: 20000, ffRule: "first", weight: w });
      if (r.kind !== "plan") throw new Error("wrong kind");
      return r.run;
    };
    const w3 = run(3);
    const w5 = run(5);
    expect(w5.expanded).toBeGreaterThan(w3.expanded);
    // the numbers quoted in planning-17 (ground search)
    expect([w3.baseline!.expanded, w3.expanded, w5.expanded]).toEqual([912, 186, 339]);
    expect(w3.baseline!.plan).toBe(12);
    expect(w3.plan!.length).toBe(12);
    expect(w5.plan!.length).toBe(16);
    expect(QUESTIONS.find((q) => q.id === "planning-17")!.answer).toBe(false);
  });

  it("ignores the weight for strategies that are not A*", () => {
    const r = runPlanJob({ kind: "plan", cfg: tower4, mode: "ground", strategy: "bfs", cap: 2000, ffRule: "first", weight: 3 });
    if (r.kind !== "plan") throw new Error("wrong kind");
    expect(r.run.baseline).toBeUndefined();
    expect(isWeighted("bfs")).toBe(false);
  });
});

describe("sampled accuracy job", () => {
  it("reports progress for every sampled state", () => {
    const seen: [number, number][] = [];
    const r = runPlanJob({ kind: "sampled", cfg: tower4, withLevel: true, withHPlus: true, maxExpanded: 2000, samples: 8, walkLength: 6, seed: 3 }, (d, t) => seen.push([d, t]));
    if (r.kind !== "sampled") throw new Error("wrong kind");
    expect(seen.length).toBe(r.report.rows.length + r.report.unsolved);
    expect(seen.at(-1)![0]).toBe(seen.at(-1)![1]);
    expect(r.report.summary.find((s) => s.key === "hplus")!.overestimates).toBe(0);
  });
});

describe("live search progress", () => {
  it("reports every 50 expansions with the cap, the frontier and the f being expanded, ground and lifted", () => {
    for (const mode of ["ground", "lifted"] as const) {
      const calls: [number, number, { frontier: number; f: number } | undefined][] = [];
      const r = runPlanJob({ kind: "plan", cfg: road6, mode, strategy: "astar-hmax", cap: 20000, ffRule: "first" }, (d, t, s) => calls.push([d, t, s]));
      if (r.kind !== "plan") throw new Error("wrong kind");
      expect(calls.length).toBe(Math.floor(r.run.expanded / 50));
      expect(calls.map((c) => c[0])).toEqual(calls.map((_, i) => 50 * (i + 1)));
      expect(calls.every((c) => c[1] === 20000 && c[2]!.frontier > 0)).toBe(true);
      // A* with a consistent-enough h expands in nondecreasing f, ending at the optimal cost 11
      const fs = calls.map((c) => c[2]!.f);
      expect(Math.max(...fs)).toBeLessThanOrEqual(11);
    }
  });
});

describe("the landmark planner, ground and lifted", () => {
  it("runs ground first and lifted with the same plan length", () => {
    const g = runPlanJob({ kind: "plan", cfg: tower4, mode: "ground", strategy: "astar-hlm", cap: 1000, ffRule: "first" });
    if (g.kind !== "plan") throw new Error("wrong kind");
    expect(g.run.plan!.length).toBe(4);
    const l = runPlanJob({ kind: "plan", cfg: tower4, mode: "lifted", strategy: "astar-hlm", cap: 1000, ffRule: "first" });
    if (l.kind !== "plan") throw new Error("wrong kind");
    expect(l.run.plan!.length).toBe(4);
  });
});
