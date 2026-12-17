import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, liftedHff, liftedHmax, liftedPlan, liftedRelaxedPlan, liftedSuccessors, packageDeliverySchemas, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { sussmanSchemas } from "@/lib/algorithms/liftedPop";
import { apply, hFF, hFFBest, hMax, plan, relaxedPlan, satisfiesGoal, simulatePlan, type RelaxedPlan } from "@/lib/algorithms/planning";
import { heuristicAccuracy, summarize } from "@/lib/algorithms/heuristicAccuracy";
import { graphPlan } from "@/lib/algorithms/graphplan";
import { groundGraphPlan, liftedGraphPlan } from "@/lib/algorithms/liftedGraphplan";
import { mulberry32 } from "@/lib/random/rng";
import { QUESTIONS } from "@/data/questions/bank";

const domains: [string, () => Domain][] = [
  ["Sussman", sussmanSchemas],
  ["blocks 4", () => blocksDomain(4)],
  ["gripper 3", () => gripperDomain(3)],
  ["road 4/2/2", () => roadDeliveryDomain(4, 2, 2)],
  ["package delivery", packageDeliverySchemas],
];

function walkStates(d: Domain, steps = 10, walks = 3): Set<string>[] {
  const rng = mulberry32(11);
  const out: Set<string>[] = [];
  for (let w = 0; w < walks; w++) {
    let s = new Set(d.init);
    out.push(s);
    for (let i = 0; i < steps; i++) {
      const acts = liftedSuccessors(d, s);
      if (!acts.length) break;
      s = apply(s, acts[Math.floor(rng() * acts.length)]);
      out.push(s);
    }
  }
  return out;
}

/** Run a relaxed plan from the state with delete lists ignored: every precondition must hold in turn, and the goals at the end. */
function relaxedRunReaches(state: Set<string>, rp: RelaxedPlan, goal: string[]) {
  const facts = new Set(state);
  for (const a of rp.actions) {
    if (!a.pre.every((p) => facts.has(p))) return false;
    for (const f of a.add) facts.add(f);
  }
  return goal.every((g) => facts.has(g));
}

describe("the FF heuristic", () => {
  it.each(domains)("extracts relaxed plans that reach the goal, ground and lifted, never below h_max (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    for (const s of walkStates(d)) {
      const g = relaxedPlan(p, s);
      const l = liftedRelaxedPlan(d, s);
      const hm = hMax(p, s);
      expect(liftedHmax(d, s)).toBe(hm);
      if (!Number.isFinite(hm)) {
        expect(g.h).toBe(Infinity);
        expect(l.h).toBe(Infinity);
        continue;
      }
      expect(relaxedRunReaches(s, g, d.goal)).toBe(true);
      expect(relaxedRunReaches(s, l, d.goal)).toBe(true);
      expect(g.h).toBeGreaterThanOrEqual(hm);
      expect(l.h).toBeGreaterThanOrEqual(hm);
      expect(g.h === 0).toBe(satisfiesGoal(s, d.goal));
      expect(l.h === 0).toBe(satisfiesGoal(s, d.goal));
      expect(new Set(l.actions.map((a) => a.name)).size).toBe(l.h);
    }
  });

  it("can overestimate: reversing a tower of 4 blocks takes 4 moves, but h_FF says 5 (planning-15)", () => {
    const d = blocksDomain(4);
    const p = toProblem(d);
    expect(plan(p, "bfs").plan!.length).toBe(4);
    expect(hFF(p, d.init)).toBe(5);
    const l = liftedRelaxedPlan(d, d.init);
    expect(l.h).toBe(5);
    // Move(C, D, A) is chosen for Clear(D) and Move(C, D, B) for On(C,B): either alone would give Clear(D).
    expect(l.actions.map((a) => a.name)).toEqual(["ToTable(A, B)", "Move(B, C, A)", "Move(C, D, A)", "Move(C, D, B)", "FromTable(D, C)"]);
    expect(QUESTIONS.find((q) => q.id === "planning-15")!.answer).toBe(false);
  });

  it("so A* with h_FF can return a longer plan than A* with h_max", () => {
    const d = roadDeliveryDomain(6, 2, 3);
    const opt = liftedPlan(d, "astar-hmax").plan!;
    const ff = liftedPlan(d, "astar-hff").plan!;
    expect(opt.length).toBe(11);
    expect(ff.length).toBeGreaterThan(opt.length);
    for (const pl of [opt, ff]) expect(satisfiesGoal(new Set(simulatePlan(d.init, pl).at(-1)), d.goal)).toBe(true);
  });

  it.each(domains)("greedy and A* search on h_FF return valid plans, ground and lifted (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    for (const st of ["greedy-hff", "astar-hff"] as const) {
      for (const pl of [plan(p, st).plan!, liftedPlan(d, st).plan!]) expect(satisfiesGoal(new Set(simulatePlan(d.init, pl).at(-1)), d.goal)).toBe(true);
    }
    expect(liftedHff(d, d.init)).toBe(liftedRelaxedPlan(d, d.init).h);
  });
});

describe("mutex checks are counted", () => {
  it.each(domains)("the same number for the lifted and ground planning graphs, since the graphs are identical (%s)", (_, make) => {
    const d = make();
    const l = liftedGraphPlan(d);
    const g = groundGraphPlan(d);
    expect(l.mutexChecks).toBeGreaterThan(0);
    expect(l.mutexChecks).toBe(g.mutexChecks);
    expect(graphPlan(toProblem(d)).mutexChecks).toBe(g.mutexChecks);
  });

  it("only the GraphPlan-level heuristic spends them", () => {
    const d = packageDeliverySchemas();
    expect(liftedPlan(d, "astar-hlevel").heuristicMutexChecks).toBeGreaterThan(0);
    for (const st of ["bfs", "astar-hmax", "astar-hff", "greedy-hff"] as const) expect(liftedPlan(d, st).heuristicMutexChecks).toBe(0);
  });
});

describe("the FF achiever rule (prefer an action serving several open subgoals, then the easiest)", () => {
  it.each(domains)("still extracts valid relaxed plans, ground and lifted equal, never below h_max (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    for (const s of walkStates(d)) {
      const g = relaxedPlan(p, s, "ff");
      const l = liftedRelaxedPlan(d, s, undefined, undefined, undefined, "ff");
      const hm = hMax(p, s);
      if (!Number.isFinite(hm)) {
        expect(g.h).toBe(Infinity);
        expect(l.h).toBe(Infinity);
        continue;
      }
      expect(relaxedRunReaches(s, g, d.goal)).toBe(true);
      expect(relaxedRunReaches(s, l, d.goal)).toBe(true);
      expect(g.h).toBeGreaterThanOrEqual(hm);
      expect(l.h).toBe(g.h);
      expect(new Set(l.actions.map((a) => a.name)).size).toBe(l.h);
    }
  });

  it("removes the tower-of-4 overestimate: one Move(C, D, B) gives both Clear(D) and On(C,B)", () => {
    const d = blocksDomain(4);
    const p = toProblem(d);
    expect(hFFBest(p, d.init)).toBe(4);
    const l = liftedRelaxedPlan(d, d.init, undefined, undefined, undefined, "ff");
    expect(l.h).toBe(4);
    expect(l.actions.map((a) => a.name)).toContain("Move(C, D, B)");
    expect(l.actions.map((a) => a.name)).not.toContain("Move(C, D, A)");
  });

  it.each([4, 5])("never overestimates along the optimal plan for a tower of %i, where the first-found rule does", (n) => {
    const r = heuristicAccuracy(blocksDomain(n), { withLevel: false });
    const first = r.summary.find((x) => x.key === "hffFirst")!;
    const ff = r.summary.find((x) => x.key === "hffFF")!;
    expect(first.overestimates).toBeGreaterThan(0);
    expect(ff.overestimates).toBe(0);
    expect(ff.meanAbsError).toBeLessThan(first.meanAbsError);
  });

  it("is not better everywhere: on road 6/2/3, A* with it still overestimates and returns a longer plan", () => {
    const d = roadDeliveryDomain(6, 2, 3);
    const r = heuristicAccuracy(d, { withLevel: false });
    expect(r.summary.find((x) => x.key === "hffFF")!).toMatchObject({ states: 12, overestimates: 6, maxOver: 4 });
    const opt = r.plan!.length;
    expect(opt).toBe(11);
    const ffPlan = liftedPlan(d, "astar-hff", 20000, "ff").plan!;
    expect(ffPlan.length).toBe(14);
    expect(liftedPlan(d, "astar-hff").plan!.length).toBe(12);
    expect(QUESTIONS.find((q) => q.id === "planning-16")!.answer).toBe(false);
    expect(plan(toProblem(d), "astar-hff", 20000, "ff").plan!.length).toBe(ffPlan.length);
    expect(satisfiesGoal(new Set(simulatePlan(d.init, ffPlan).at(-1)), d.goal)).toBe(true);
  });
});

describe("heuristic accuracy along an optimal plan", () => {
  it.each(domains)("h* is read off the plan, h_max and the GraphPlan level never overestimate (%s)", (_, make) => {
    const d = make();
    const r = heuristicAccuracy(d);
    const p = toProblem(d);
    expect(r.plan!.length).toBe(plan(p, "bfs").plan!.length);
    expect(r.rows.length).toBe(r.plan!.length + 1);
    expect(r.rows.at(-1)!).toMatchObject({ remaining: 0, hmax: 0, hlevel: 0, hlm: 0, hlmhs: 0, hlmucp: 0, hlmocp: 0, hlmcut: 0, hpdb: 0, hpdbg: null, hplus: 0, hadd: 0, hffFirst: 0, hffFF: 0, action: "" });
    expect(r.hPlusCapped).toBe(0);
    for (const row of r.rows) {
      expect(row.hmax).toBeLessThanOrEqual(row.remaining);
      // h_max ≤ h⁺ ≤ h*, and h⁺ never exceeds any relaxed plan's length (h_FF) nor h_add
      expect(row.hplus!).toBeGreaterThanOrEqual(row.hmax);
      expect(row.hplus!).toBeLessThanOrEqual(row.remaining);
      expect(row.hplus!).toBeLessThanOrEqual(row.hffFirst);
      expect(row.hplus!).toBeLessThanOrEqual(row.hffFF);
      expect(row.hplus!).toBeLessThanOrEqual(row.hadd);
      // the landmark hitting set is a lower bound on h⁺; the landmark count is not even below h*
      expect(row.hlmhs!).toBeLessThanOrEqual(row.hplus!);
      expect(row.hlmhs!).toBeLessThanOrEqual(row.hlm!);
      // uniform ≤ optimal cost partitioning ≤ hitting set
      expect(row.hlmucp!).toBeLessThanOrEqual(row.hlmocp!);
      expect(row.hlmocp!).toBeLessThanOrEqual(row.hlmhs!);
      // h_max ≤ LM-cut ≤ h⁺
      expect(row.hlmcut!).toBeGreaterThanOrEqual(row.hmax);
      expect(row.hlmcut!).toBeLessThanOrEqual(row.hplus!);
      expect(row.hlevel!).toBeLessThanOrEqual(row.remaining);
      expect(row.hlevel!).toBeGreaterThanOrEqual(row.hmax);
    }
    for (const k of ["hmax", "hlevel", "hlmucp", "hlmocp", "hlmhs", "hlmcut", "hpdb", "hplus"] as const) expect(r.summary.find((x) => x.key === k)!.overestimates).toBe(0);
    expect(r.matches).toBeGreaterThan(0);
    expect(r.mutexChecks).toBeGreaterThan(0);
  });

  it("summaries count overestimates, the worst one, exact hits and the mean absolute error", () => {
    const rows = [
      { step: 0, action: "a", remaining: 3, state: [], hmax: 2, hlevel: null, hlm: null, hlmhs: null, hlmucp: null, hlmocp: null, hlmcut: null, hpdb: null, hpdbg: null, hplus: 3, hadd: 4, hffFirst: 5, hffFF: 3 },
      { step: 1, action: "b", remaining: 2, state: [], hmax: 2, hlevel: null, hlm: null, hlmhs: null, hlmucp: null, hlmocp: null, hlmcut: null, hpdb: null, hpdbg: null, hplus: null, hadd: 2, hffFirst: 2, hffFF: 1 },
      { step: 2, action: "", remaining: 0, state: [], hmax: 0, hlevel: null, hlm: null, hlmhs: null, hlmucp: null, hlmocp: null, hlmcut: null, hpdb: null, hpdbg: null, hplus: 0, hadd: 0, hffFirst: 0, hffFF: 0 },
      { step: 3, action: "dead end", remaining: Infinity, state: [], hmax: Infinity, hlevel: null, hlm: null, hlmhs: null, hlmucp: null, hlmocp: null, hlmcut: null, hpdb: null, hpdbg: null, hplus: Infinity, hadd: Infinity, hffFirst: Infinity, hffFF: Infinity },
    ];
    expect(summarize(rows, "hffFirst")).toEqual({ key: "hffFirst", states: 3, overestimates: 1, maxOver: 2, meanAbsError: 2 / 3, exact: 2 });
    expect(summarize(rows, "hmax")).toMatchObject({ overestimates: 0, maxOver: 0, meanAbsError: 1 / 3, exact: 2 });
    expect(summarize(rows, "hlevel")).toMatchObject({ states: 0, meanAbsError: 0 });
    // a state whose h⁺ search hit the cap, and a dead end (h* = ∞), are left out
    expect(summarize(rows, "hplus")).toMatchObject({ states: 2, exact: 2, meanAbsError: 0 });
  });

  it("leaves the GraphPlan level out when asked", () => {
    const r = heuristicAccuracy(blocksDomain(4), { withLevel: false });
    expect(r.rows.every((x) => x.hlevel === null)).toBe(true);
    expect(r.summary.map((x) => x.key)).toEqual(["hmax", "hlmucp", "hlmocp", "hlmhs", "hlmcut", "hpdb", "hplus", "hlm", "hadd", "hffFirst", "hffFF"]);
    expect(heuristicAccuracy(blocksDomain(4), { withLevel: false, withHPlus: false, withLandmarks: false }).summary.map((x) => x.key)).toEqual(["hmax", "hpdb", "hadd", "hffFirst", "hffFF"]);
    expect(r.mutexChecks).toBe(0);
  });
});
