import { describe, expect, it } from "vitest";
import { dpll, satisfies, type Clause } from "@/lib/algorithms/sat";
import { encode, satPlan } from "@/lib/algorithms/satplan";
import { keyAndDoor, packageDelivery, plan, sussmanAnomaly, type PlanningProblem } from "@/lib/algorithms/planning";
import { mutexLevel } from "@/lib/algorithms/graphplan";
import { blocksDomain, gripperDomain, groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { mulberry32 } from "@/lib/random/rng";
import { runPlanJob } from "@/lib/simulation/planJobs";

const brute = (n: number, cs: Clause[]) => {
  for (let m = 0; m < 1 << n; m++) {
    const model = [false, ...Array.from({ length: n }, (_, i) => !!(m & (1 << i)))];
    if (satisfies(model, cs)) return true;
  }
  return false;
};

describe("DPLL", () => {
  it("finds models that satisfy every clause, and proves small unsatisfiable formulas", () => {
    expect(dpll(2, [[1, 2], [-1, 2], [1, -2]]).model!.slice(1)).toEqual([true, true]);
    expect(dpll(1, [[1], [-1]]).sat).toBe(false);
    expect(dpll(0, []).sat).toBe(true);
    // three pigeons, two holes: p(i,h) = 1 + 2i + h
    const v = (i: number, h: number) => 1 + 2 * i + h;
    const php: Clause[] = [0, 1, 2].map((i) => [v(i, 0), v(i, 1)]);
    for (const h of [0, 1]) for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) php.push([-v(i, h), -v(j, h)]);
    const r = dpll(6, php);
    expect(r.sat).toBe(false);
    expect(r.conflicts).toBeGreaterThan(0);
  });

  it("agrees with brute force on random 3-SAT formulas around the threshold", () => {
    const rng = mulberry32(42);
    for (let k = 0; k < 120; k++) {
      const n = 3 + Math.floor(rng() * 8);
      const m = Math.round(n * (3 + rng() * 2.5));
      const cs: Clause[] = Array.from({ length: m }, () => Array.from({ length: 3 }, () => (1 + Math.floor(rng() * n)) * (rng() < 0.5 ? -1 : 1)));
      const r = dpll(n, cs);
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
    }
  });

  it("records a trace of decisions, propagations, conflicts and backtracks", () => {
    const r = dpll(3, [[1, 2], [-1, 3], [-3, -2], [-1, -2]], { traceLimit: 50 });
    expect(r.sat).toBe(true);
    expect(r.trace.some((s) => s.kind === "decide")).toBe(true);
    expect(r.trace.at(-1)!.kind).toBe("sat");
  });

  it("stops at the decision cap", () => {
    const rng = mulberry32(7);
    const n = 40;
    const cs: Clause[] = Array.from({ length: 170 }, () => Array.from({ length: 3 }, () => (1 + Math.floor(rng() * n)) * (rng() < 0.5 ? -1 : 1)));
    const r = dpll(n, cs, { maxDecisions: 3 });
    if (!r.sat) expect(r.capped || r.decisions <= 3).toBe(true);
  });
});

describe("planning as satisfiability", () => {
  const problems: PlanningProblem[] = [sussmanAnomaly(), packageDelivery(), keyAndDoor(), ...[blocksDomain(4), gripperDomain(2)].map((d) => toProblem(d, groundReachable(d)))];

  it("finds a valid plan at the first satisfiable horizon: never above BFS's length, never below the GraphPlan level", () => {
    for (const p of problems) {
      const r = satPlan(p, 12);
      expect(r.valid).toBe(true);
      const T = r.steps!.length;
      expect(r.attempts.slice(0, -1).every((a) => !a.sat)).toBe(true);
      expect(r.attempts.at(-1)!.horizon).toBe(T);
      expect(T).toBeLessThanOrEqual(plan(p, "bfs", 50000).plan!.length);
      expect(T).toBeGreaterThanOrEqual(mutexLevel(p, p.init));
      // actions in one step do not interfere: every order of a step is valid, here checked by reversing each step
      const rev = r.steps!.flatMap((s) => [...s].reverse());
      let s = new Set(p.init);
      for (const a of rev) {
        expect(a.pre.every((x) => s.has(x))).toBe(true);
        s = new Set([...[...s].filter((f) => !a.del.includes(f)), ...a.add]);
      }
    }
  });

  it("Package Delivery: 5 parallel steps hold the 6 actions; the Sussman anomaly needs 3", () => {
    const d = satPlan(packageDelivery(), 10);
    expect([d.steps!.length, d.plan!.length]).toEqual([5, 6]);
    // quoted in question planning-21: one step holds two actions, every other step one
    expect(d.steps!.map((s) => s.length).sort()).toEqual([1, 1, 1, 1, 2]);
    expect(satPlan(sussmanAnomaly(), 10).steps!.length).toBe(3);
  });

  it("the encoding has the expected clause families", () => {
    const p = sussmanAnomaly();
    const e = encode(p, 2);
    const facts = new Set([...p.init, ...p.goal, ...p.actions.flatMap((a) => [...a.pre, ...a.add, ...a.del])]).size;
    expect(e.counts.init).toBe(facts);
    expect(e.counts.goal).toBe(p.goal.length);
    expect(e.counts.frame).toBe(2 * facts * 2);
    expect(e.vars).toBe(3 * facts + 2 * p.actions.length);
  });

  it("reports no plan when the goal is unreachable", () => {
    const p: PlanningProblem = { name: "stuck", init: ["A"], goal: ["B"], actions: [{ name: "Loop", pre: ["A"], add: ["A"], del: [] }] };
    const r = satPlan(p, 4);
    expect(r.plan).toBeNull();
    expect(r.attempts).toHaveLength(5);
  });

  it("runs as a worker job with BFS for comparison", () => {
    const r = runPlanJob({ kind: "satplan", source: { preset: "delivery" }, maxHorizon: 10 });
    if (r.kind !== "satplan") throw new Error();
    expect(r.bfsLength).toBe(6);
    expect(r.result.steps).toHaveLength(5);
  });
});

describe("CNF conversion and DPLL replay (logic lab)", () => {
  it("the CNF is equivalent to the formula on every model, for many formulas", async () => {
    const { parse, toCNF, models, evaluate } = await import("@/lib/algorithms/logic");
    const fs = ["(P | Q) & (!P | R) & (!Q | R) & !R", "(X <-> Y) & (Y <-> !Z) & (X | Z)", "P -> (Q -> P)", "!(A & B) | (C <-> A)", "(A -> B) <-> (!B -> !A)", "P & !P", "(A | B) & (C | D) & (E | F)"];
    for (const f of fs) {
      const e = parse(f);
      const c = toCNF(e);
      expect(c.tooLarge).toBe(false);
      for (const m of models(c.vars)) {
        const cnfTrue = c.clauses.every((cl) => cl.some((l) => (l > 0 ? m[c.vars[l - 1]] : !m[c.vars[-l - 1]])));
        expect(cnfTrue).toBe(evaluate(e, m));
      }
    }
    // a tautology has no clauses; a contradiction contains the empty clause or contradicting units
    expect(toCNF(parse("P | !P")).clauses).toEqual([]);
    expect(toCNF(parse("(A | B) & (C | D) & (E | F)")).clauses.length).toBe(3);
    // distribution blows up: (A1&B1)|(A2&B2)|... has 2^k clauses
    const big = Array.from({ length: 9 }, (_, i) => `(A${i} & B${i})`).join(" | ");
    expect(toCNF(parse(big)).tooLarge).toBe(true);
  });

  it("DPLL refutes the four-clause example with one decision, and frames replay the trail", async () => {
    const { parse, toCNF } = await import("@/lib/algorithms/logic");
    const { dpllFrames } = await import("@/lib/algorithms/sat");
    const c = toCNF(parse("(P | Q) & (!P | R) & (!Q | R) & !R"));
    const r = dpll(c.vars.length, c.clauses, { traceLimit: 400 });
    expect(r.sat).toBe(false);
    // ¬R is a unit: propagation forces ¬R, then ¬P and ¬Q, and P ∨ Q is falsified: no decision at all
    expect(r.decisions).toBe(0);
    expect(r.conflicts).toBe(1);
    const fr = dpllFrames(c.clauses, r.trace);
    expect(fr[fr.length - 1].status).toContain("conflict");
    // a satisfiable one ends with every clause satisfied and agrees with the model
    const s = toCNF(parse("(A | B) & (!A | C) & (!B | !C) & (A | !C)"));
    const rs = dpll(s.vars.length, s.clauses, { traceLimit: 400 });
    expect(rs.sat).toBe(true);
    const fs = dpllFrames(s.clauses, rs.trace);
    const last = fs[fs.length - 1];
    expect(last.status.every((x) => x === "satisfied")).toBe(true);
    for (const l of last.trail) expect(rs.model![Math.abs(l)]).toBe(l > 0);
    // after a backtrack the undone decision is gone from the trail
    const u = toCNF(parse("(A | B | C) & (!A | !B) & (!B | !C) & (!A | !C) & (!A | B)"));
    const ru = dpll(u.vars.length, u.clauses, { traceLimit: 400 });
    const fu = dpllFrames(u.clauses, ru.trace);
    fu.forEach((f) => {
      if (f.step?.kind === "backtrack") expect(f.trail).not.toContain(f.step.literal);
    });
  });
});
