import { describe, expect, it } from "vitest";
import { round } from "@/lib/statistics/stats";
import { cdcl, cdclBatch, cdclChoiceBatch, cdclDecayBatch, cdclRestartBatch, cdclRestartReliability, ratioInterval, cdclRephaseBatch, cdclVariants, dpll, luby, random3Sat, satisfies, type Clause } from "@/lib/algorithms/sat";
import { encode, phaseMask, satPlan } from "@/lib/algorithms/satplan";
import { keyAndDoor, packageDelivery, plan, sussmanAnomaly, type PlanningProblem } from "@/lib/algorithms/planning";
import { mutexLevel } from "@/lib/algorithms/graphplan";
import { blocksDomain, gripperDomain, groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { mulberry32 } from "@/lib/random/rng";
import { cdclChoice, planNonInferiority, planPilotSpread, planReestimate, planPilot, planRestartCheck, planRestartPowered, planRestartSequential, planRestartSelection, ratioTestSize, runPlanJob, type SatSource } from "@/lib/simulation/planJobs";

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

describe("CDCL (clause learning)", () => {
  it("agrees with brute force on random 3-SAT, and every learned clause follows from the input", () => {
    const rng = mulberry32(99);
    for (let k = 0; k < 150; k++) {
      const n = 3 + Math.floor(rng() * 9);
      const m = Math.round(n * (3 + rng() * 2.5));
      const cs: Clause[] = Array.from({ length: m }, () => Array.from({ length: 3 }, () => (1 + Math.floor(rng() * n)) * (rng() < 0.5 ? -1 : 1)));
      const r = cdcl(n, cs, { keepLearned: 50 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      // implied: the input plus the negation of a learned clause has no model
      for (const c of r.learned) expect(brute(n, [...cs, ...c.map((l) => [-l])])).toBe(false);
    }
  });

  it("refutes pigeonhole formulas and backjumps over levels", () => {
    const php = (p: number, h: number) => {
      const v = (i: number, j: number) => 1 + i * h + j;
      const cs: Clause[] = Array.from({ length: p }, (_, i) => Array.from({ length: h }, (_, j) => v(i, j)));
      for (let j = 0; j < h; j++) for (let a = 0; a < p; a++) for (let b = a + 1; b < p; b++) cs.push([-v(a, j), -v(b, j)]);
      return { n: p * h, cs };
    };
    for (const [p, h] of [[3, 2], [4, 3], [5, 4]]) {
      const { n, cs } = php(p, h);
      const r = cdcl(n, cs);
      expect(r.sat).toBe(false);
      expect(r.learnedCount).toBeGreaterThan(0);
    }
    expect(cdcl(1, [[1], [-1]]).sat).toBe(false);
    expect(cdcl(0, []).sat).toBe(true);
    expect(cdcl(2, [[]]).sat).toBe(false);
  });

  it("finds the same first satisfiable horizon as DPLL, with valid plans", () => {
    for (const p of [sussmanAnomaly(), packageDelivery(), keyAndDoor(), toProblem(gripperDomain(2), groundReachable(gripperDomain(2)))]) {
      const a = satPlan(p, 10);
      const b = satPlan(p, 10, 200000, undefined, "cdcl");
      expect(b.steps!.length).toBe(a.steps!.length);
      expect(b.valid).toBe(true);
      expect(b.attempts.map((x) => x.sat)).toEqual(a.attempts.map((x) => x.sat));
    }
  });

  it("two-handed robot, 3 balls: at the hardest horizon (T = 6, unsatisfiable) CDCL needs 412 decisions where DPLL needs 11,366", () => {
    const p = toProblem(gripperDomain(3), groundReachable(gripperDomain(3)));
    const a = satPlan(p, 8);
    const b = satPlan(p, 8, 200000, undefined, "cdcl");
    const at = (r: typeof a, T: number) => r.attempts.find((x) => x.horizon === T)!;
    expect(at(a, 6).sat).toBe(false);
    expect(at(a, 6).decisions).toBe(11366);
    expect(at(b, 6).decisions).toBe(412);
    expect(at(b, 6).longJumps!).toBeGreaterThan(0);
    // the learned examples come from that horizon and read as fact/action names at times
    expect(b.learnedExamples.length).toBeGreaterThan(0);
    for (const ex of b.learnedExamples) {
      expect(ex.horizon).toBe(6);
      for (const f of ex.forbidden) expect(f).toMatch(/@\d+$/);
    }
  });

  it("the worker job compares both solvers on request", () => {
    const r = runPlanJob({ kind: "satplan", source: { preset: "delivery" }, maxHorizon: 8, compare: true });
    if (r.kind !== "satplan") throw new Error("wrong kind");
    expect(r.cdcl!.steps!.length).toBe(5);
    expect(r.cdcl!.solver).toBe("cdcl");
  });
});

describe("CDCL restarts and clause deletion", () => {
  it("the Luby sequence", () => {
    expect(Array.from({ length: 15 }, (_, i) => luby(i + 1))).toEqual([1, 1, 2, 1, 1, 2, 4, 1, 1, 2, 1, 1, 2, 4, 8]);
  });

  it("stays sound with frequent restarts and aggressive deletion (brute force on small formulas)", { timeout: 30000 }, () => {
    const rng = mulberry32(2024);
    let restarted = 0,
      reduced = 0;
    for (let k = 0; k < 200; k++) {
      const n = 5 + Math.floor(rng() * 7);
      const cs = random3Sat(n, Math.round(n * (3.5 + rng() * 2)), 1000 + k);
      const r = cdcl(n, cs, { restarts: true, restartUnit: 1, deletion: true, firstLimit: 2, keepLearned: 100 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      for (const c of r.learned) expect(brute(n, [...cs, ...c.map((l) => [-l])])).toBe(false);
      expect(r.learnedLive).toBe(r.learnedCount - r.deleted);
      restarted += r.restarts;
      reduced += r.deleted;
    }
    expect(restarted).toBeGreaterThan(0);
    expect(reduced).toBeGreaterThan(0);
  });

  it("random 3-SAT is seeded: same seed, same formula; 3 distinct variables per clause", () => {
    const a = random3Sat(50, 213, 7);
    expect(random3Sat(50, 213, 7)).toEqual(a);
    expect(a).toHaveLength(213);
    for (const c of a) expect(new Set(c.map(Math.abs)).size).toBe(3);
  });

  it("120 variables, 511 clauses, seed 1: restarts 1397 → 823 conflicts; deletion holds 203 clauses instead of 1396", () => {
    const rows = cdclVariants(120, random3Sat(120, 511, 1));
    const by = Object.fromEntries(rows.map((r) => [r.variant, r]));
    expect(rows.every((r) => r.sat === rows[0].sat && !r.capped)).toBe(true);
    expect([by.plain.conflicts, by.restarts.conflicts, by.deletion.conflicts, by.both.conflicts]).toEqual([1397, 823, 1303, 877]);
    expect([by.plain.live, by.deletion.live, by.both.live]).toEqual([1396, 203, 248]);
    expect(by.restarts.restarts).toBe(14);
    expect(by.plain.restarts + by.plain.deleted).toBe(0);
    // the history ends at the last conflict and never holds more than were learned
    for (const r of rows) {
      expect(r.history.at(-1)!.conflicts).toBeLessThanOrEqual(r.conflicts);
      for (const h of r.history) expect(h.learnedLive).toBeLessThanOrEqual(h.conflicts);
    }
  });

  it("30 random formulas with 100 variables: restarts win on most but not on average once deletion is added", { timeout: 30000 }, () => {
    const rows = cdclBatch(100, 4.26, Array.from({ length: 30 }, (_, i) => i + 1));
    const mean = (v: "plain" | "restarts" | "deletion" | "both") => Math.round(rows.reduce((a, r) => a + r.conflicts[v], 0) / rows.length);
    expect([mean("plain"), mean("restarts"), mean("deletion"), mean("both")]).toEqual([408, 397, 409, 452]);
    expect(rows.filter((r) => r.conflicts.restarts < r.conflicts.plain).length).toBe(18);
    expect(rows.filter((r) => r.sat).length).toBe(14);
  });

  it("runs as worker jobs, on a planning encoding too", () => {
    const r = runPlanJob({ kind: "cdcl", instance: { source: { preset: "delivery" }, horizon: 4 } });
    expect(r.kind).toBe("cdcl");
    if (r.kind !== "cdcl") return;
    expect(r.rows).toHaveLength(4);
    expect(r.rows.every((x) => !x.sat)).toBe(true);
  });
});

describe("two watched literals", () => {
  it("agree with brute force, alone and with frequent restarts and aggressive deletion", () => {
    for (let k = 0; k < 300; k++) {
      const n = 4 + (k % 9);
      const cs = random3Sat(n, Math.round(n * (3.5 + (k % 5) * 0.4)), 500 + k);
      for (const o of [{ watched: true }, { watched: true, restarts: true, restartUnit: 1, deletion: true, firstLimit: 2, keepLearned: 50 }]) {
        const r = cdcl(n, cs, o);
        expect(r.sat).toBe(brute(n, cs));
        if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
        for (const c of r.learned) expect(brute(n, [...cs, ...c.map((l) => [-l])])).toBe(false);
      }
    }
  });

  it("120 variables, seed 1: watching reads 586,620 literals where occurrence lists read 3,142,670; deletion cuts reads per conflict", () => {
    const f = random3Sat(120, 511, 1);
    const occ = cdcl(120, f);
    const w = cdcl(120, f, { watched: true });
    expect([occ.conflicts, occ.reads]).toEqual([1397, 3142670]);
    expect([w.conflicts, w.reads]).toEqual([1085, 586620]);
    expect(w.visits).toBeLessThan(occ.visits);
    const del = cdcl(120, f, { deletion: true });
    expect(del.reads).toBe(1051450);
    expect(del.reads / del.conflicts).toBeLessThan(occ.reads / occ.conflicts / 2);
  });

  it("the robot's hardest horizon: same verdict, about a third of the reads", () => {
    const e = encode(toProblem(gripperDomain(3), groundReachable(gripperDomain(3))), 6);
    const occ = cdcl(e.vars, e.clauses);
    const w = cdcl(e.vars, e.clauses, { watched: true });
    expect(occ.sat).toBe(false);
    expect(w.sat).toBe(false);
    expect([occ.reads, w.reads]).toEqual([575861, 203956]);
  });

  it("30 formulas with 100 variables: watching cuts mean reads from 412,317 to 166,936; deletion lowers them in both schemes", { timeout: 60000 }, () => {
    const mean = (rows: ReturnType<typeof cdclBatch>, v: "plain" | "deletion") => Math.round(rows.reduce((a, r) => a + r.reads[v], 0) / rows.length);
    const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
    const o = cdclBatch(100, 4.26, seeds);
    const w = cdclBatch(100, 4.26, seeds, 100000, undefined, true);
    expect([mean(o, "plain"), mean(w, "plain")]).toEqual([412317, 166936]);
    expect(mean(o, "deletion")).toBe(249264);
    expect(mean(w, "deletion")).toBe(135826);
    for (let i = 0; i < 30; i++) expect(w[i].sat).toBe(o[i].sat);
  });
});

describe("planning as SAT on a budget of literals read", () => {
  const g3 = () => toProblem(gripperDomain(3), groundReachable(gripperDomain(3)));
  it("two-handed robot, 3 balls: DPLL reads 84.6 million literals, CDCL 1.56 million, CDCL with watching 0.57 million; all find T = 7", { timeout: 60000 }, () => {
    const p = g3();
    const rs = (["dpll", "cdcl", "cdcl-watched"] as const).map((sv) => satPlan(p, 14, 1_000_000, undefined, sv));
    expect(rs.map((r) => r.reads)).toEqual([84574240, 1555771, 571737]);
    expect(rs.map((r) => r.steps?.length)).toEqual([7, 7, 7]);
    for (const r of rs) expect(r.valid).toBe(true);
    // the total is the sum over horizons
    for (const r of rs) expect(r.attempts.reduce((a, x) => a + x.reads, 0)).toBe(r.reads);
  });

  it("with 1,000,000 literals only watched CDCL finds the plan; DPLL refutes up to T = 4, CDCL up to T = 6", () => {
    const j = runPlanJob({ kind: "satbudget", source: { cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } }, maxHorizon: 14, budget: 1_000_000 });
    if (j.kind !== "satbudget") throw new Error("kind");
    const [d, c, w] = j.results;
    expect([d.steps, c.steps]).toEqual([null, null]);
    expect(w.steps?.length).toBe(7);
    const deepest = (r: (typeof j.results)[number]) => Math.max(...r.attempts.filter((a) => !a.sat && !a.capped).map((a) => a.horizon));
    expect([deepest(d), deepest(c)]).toEqual([4, 6]);
    expect(d.attempts.at(-1)!.capped).toBe(true);
    expect(c.attempts.at(-1)!.capped).toBe(true);
  });

  it("a budget never changes an answer, only whether it is reached", () => {
    for (const p of [sussmanAnomaly(), packageDelivery(), keyAndDoor()])
      for (const sv of ["dpll", "cdcl", "cdcl-watched"] as const) {
        const free = satPlan(p, 10, 1_000_000, undefined, sv);
        const tight = satPlan(p, 10, 1_000_000, undefined, sv, { maxReads: 500 });
        if (tight.steps) expect(tight.steps.length).toBe(free.steps!.length);
        else expect(tight.attempts.at(-1)!.capped).toBe(true);
      }
  });
});

describe("choosing the next variable: a heap and phase saving", () => {
  it("the heap makes exactly the scan's decisions; phase saving stays sound against brute force", () => {
    for (let k = 0; k < 200; k++) {
      const n = 4 + (k % 9);
      const cs = random3Sat(n, Math.round(n * (3.5 + (k % 5) * 0.4)), 900 + k);
      for (const restarts of [false, true]) {
        const base = { watched: true, restarts, restartUnit: 1, keepLearned: 50 };
        const scan = cdcl(n, cs, base);
        const heap = cdcl(n, cs, { ...base, heap: true });
        expect([heap.sat, heap.conflicts, heap.decisions, heap.reads]).toEqual([scan.sat, scan.conflicts, scan.decisions, scan.reads]);
        expect(heap.learned).toEqual(scan.learned);
        for (const r of [cdcl(n, cs, { ...base, phaseSaving: true }), cdcl(n, cs, { ...base, heap: true, phaseSaving: true })]) {
          expect(r.sat).toBe(brute(n, cs));
          if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
          for (const c of r.learned) expect(brute(n, [...cs, ...c.map((l) => [-l])])).toBe(false);
        }
      }
    }
  });

  it("20 random formulas, 100 variables, restarts: the heap compares 313,167 variables where the scan compares 828,900; phase saving reads 2,569,175 literals instead of 2,809,009", { timeout: 60000 }, () => {
    const { totals, rows } = cdclChoiceBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1), true);
    const by = Object.fromEntries(totals.map((x) => [x.variant, x]));
    expect(rows).toHaveLength(20);
    expect(by.scan.conflicts).toBe(by.heap.conflicts);
    expect(by.scan.reads).toBe(2809009);
    expect([by.scan.choiceSteps, by.heap.choiceSteps]).toEqual([828900, 313167]);
    expect(by["heap-phase"].reads).toBe(2569175);
    expect(by["scan-phase"].reads).toBe(by["heap-phase"].reads);
    expect(totals.every((x) => x.solved === 20)).toBe(true);
  });

  it("two-handed robot, 3 balls: phase saving reads more (711,992 vs 571,737 without restarts); on the robot preset the heap costs more than the scan", { timeout: 60000 }, () => {
    const g = cdclChoice({ source: { cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } }, maxHorizon: 14 }, false);
    const by = Object.fromEntries(g.totals.map((x) => [x.variant, x]));
    expect([by.heap.reads, by["heap-phase"].reads]).toEqual([571737, 711992]);
    expect([by.scan.choiceSteps, by.heap.choiceSteps]).toEqual([247236, 70696]);
    expect(g.rows).toHaveLength(8);
    expect(g.totals.every((x) => x.solved === 1)).toBe(true);
    const r = cdclChoice({ source: { preset: "robot" }, maxHorizon: 14 }, false);
    const rb = Object.fromEntries(r.totals.map((x) => [x.variant, x]));
    expect([rb.scan.choiceSteps, rb.heap.choiceSteps]).toEqual([35, 184]);
  });

  it("satPlan with the options still returns valid plans of the same length", () => {
    for (const p of [sussmanAnomaly(), keyAndDoor(), packageDelivery()]) {
      const a = satPlan(p, 12, 200000, undefined, "cdcl-watched");
      const b = satPlan(p, 12, 200000, undefined, "cdcl-watched", { cdcl: { heap: true, phaseSaving: true, restarts: true } });
      expect(b.valid).toBe(true);
      expect(b.steps!.length).toBe(a.steps!.length);
      expect(b.choiceSteps).toBeGreaterThan(0);
    }
  });
});

describe("phase saving by variable kind", () => {
  it("a mask limits phase saving to its variables; with an all-true mask it is plain phase saving, with an all-false one plain CDCL", () => {
    for (let k = 0; k < 60; k++) {
      const n = 6 + (k % 7);
      const cs = random3Sat(n, Math.round(n * 4.2), 1300 + k);
      const base = { watched: true, heap: true, restarts: true, restartUnit: 1 };
      const all = cdcl(n, cs, { ...base, phaseSaving: true });
      const masked = cdcl(n, cs, { ...base, phaseSaving: true, phaseMask: Array(n + 1).fill(true) });
      expect([masked.conflicts, masked.reads]).toEqual([all.conflicts, all.reads]);
      const off = cdcl(n, cs, { ...base, phaseSaving: true, phaseMask: Array(n + 1).fill(false) });
      const plain = cdcl(n, cs, base);
      expect([off.conflicts, off.reads]).toEqual([plain.conflicts, plain.reads]);
      const half = cdcl(n, cs, { ...base, phaseSaving: true, phaseMask: Array.from({ length: n + 1 }, (_, v) => v % 2 === 0) });
      expect(half.sat).toBe(brute(n, cs));
      if (half.sat) expect(satisfies(half.model!, cs)).toBe(true);
    }
  });

  it("the masks split an encoding into fact and action variables", () => {
    const enc = encode(keyAndDoor(), 3);
    const f = phaseMask(enc, "facts"),
      a = phaseMask(enc, "actions");
    for (let v = 1; v <= enc.vars; v++) expect(f[v] !== a[v]).toBe(true);
    expect(f[0] || a[0]).toBe(false);
    expect(enc.describe(enc.actionVar(0, 0))).toContain("@0");
    expect(a[enc.actionVar(0, 0)]).toBe(true);
    expect(f[enc.factVar(keyAndDoor().goal[0], 3)]).toBe(true);
  });

  it("two-handed robot, 3 balls, no restarts: fact phases read 847,878 literals, action phases 707,046, all 711,992, none 571,737", { timeout: 60000 }, () => {
    const r = cdclChoice({ source: { cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } }, maxHorizon: 14 }, false);
    expect(r.scopes!.map((x) => [x.scope, x.reads])).toEqual([["none", 571737], ["all", 711992], ["facts", 847878], ["actions", 707046], ["skip-learned", 711992], ["recent-8", 763809], ["recent-64", 711992], ["actions-recent-8", 707046], ["actions-recent-64", 707046]]);
    // with restarts, action phases alone read fewer than none
    const rr = cdclChoice({ source: { cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } }, maxHorizon: 14 }, true);
    const by = Object.fromEntries(rr.scopes!.map((x) => [x.scope, x.reads]));
    expect([by.none, by.actions, by.facts]).toEqual([289599, 269214, 419466]);
    // random formulas have no fact / action kinds: only the rephasing rows, and only with restarts
    expect(cdclChoice({ random: { n: 30, ratio: 4.26, seeds: [1, 2] } }, false).scopes).toBeUndefined();
    expect(cdclChoice({ random: { n: 30, ratio: 4.26, seeds: [1, 2] } }, true).scopes!.map((x) => x.scope)).toEqual(["none", "all", "rephase-true", "rephase-best", "rephase-walk", "reuse-none", "reuse-all", "recent-8", "recent-64"]);
  });
});

describe("phase saving that skips the last learned clause", () => {
  it("without restarts it is exactly plain phase saving (the clause's variables are never free between conflicts); with restarts it stays sound", () => {
    for (let k = 0; k < 80; k++) {
      const n = 6 + (k % 9);
      const cs = random3Sat(n, Math.round(n * 4.2), 1700 + k);
      const base = { watched: true, heap: true, phaseSaving: true };
      const a = cdcl(n, cs, base),
        b = cdcl(n, cs, { ...base, phaseSkipLearned: true });
      expect([b.sat, b.conflicts, b.decisions, b.reads]).toEqual([a.sat, a.conflicts, a.decisions, a.reads]);
      const r = cdcl(n, cs, { ...base, phaseSkipLearned: true, restarts: true, restartUnit: 1 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
    }
  });

  it("two-handed robot with restarts: skipping reads 380,224 literals, more than plain phase saving (362,967); without restarts the same 711,992", { timeout: 60000 }, () => {
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const by = (restarts: boolean) => Object.fromEntries(cdclChoice({ source: src, maxHorizon: 14 }, restarts).scopes!.map((x) => [x.scope, x.reads]));
    const r = by(true);
    expect([r.all, r["skip-learned"], r.none]).toEqual([362967, 380224, 289599]);
    const n = by(false);
    expect(n["skip-learned"]).toBe(n.all);
    expect(n.all).toBe(711992);
  });
});

describe("rephasing at restarts", () => {
  it("stays sound, counts its resets, and does nothing without restarts", () => {
    let resets = 0;
    for (let k = 0; k < 80; k++) {
      const n = 6 + (k % 9);
      const cs = random3Sat(n, Math.round(n * 4.2), 2100 + k);
      for (const mode of ["true", "best"] as const) {
        const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, rephase: mode, rephaseEvery: 1 });
        expect(r.sat).toBe(brute(n, cs));
        if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
        expect(r.rephases).toBeLessThanOrEqual(r.restarts);
        resets += r.rephases;
        const a = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true }),
          b = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, rephase: mode });
        if (mode === "true") expect([b.conflicts, b.reads, b.rephases]).toEqual([a.conflicts, a.reads, 0]);
        else expect(b.conflicts).toBe(a.conflicts);
      }
    }
    expect(resets).toBeGreaterThan(0);
  });

  it("two-handed robot with restarts: rephasing every 4 restarts reads 363,348 (to true) and 384,409 (to the best), never below 289,599 for no phase saving", { timeout: 60000 }, () => {
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const by = Object.fromEntries(cdclChoice({ source: src, maxHorizon: 14 }, true).scopes!.map((x) => [x.scope, x.reads]));
    expect([by["rephase-true"], by["rephase-best"], by.none]).toEqual([363348, 384409, 289599]);
    expect(by["rephase-walk"]).toBe(407055);
    expect(cdclChoice({ source: src, maxHorizon: 14 }, false).scopes!.some((x) => x.scope.startsWith("rephase"))).toBe(false);
  });
});

describe("rephasing to a WalkSAT result", () => {
  it("stays sound, counts its flips and reads, and is reproducible for a seed", () => {
    let flips = 0;
    for (let k = 0; k < 80; k++) {
      const n = 6 + (k % 9);
      const cs = random3Sat(n, Math.round(n * 4.2), 3100 + k);
      const opts = { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, rephase: "walk" as const, rephaseEvery: 1, walkSeed: k };
      const r = cdcl(n, cs, opts);
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      expect(r.walkFlips).toBeLessThanOrEqual(r.rephases * n);
      if (r.rephases) {
        const best = cdcl(n, cs, { ...opts, rephase: "best" });
        // the walk reads at least every input clause once per rephase on top of what tracking the best costs
        if (best.conflicts === r.conflicts && best.reads === r.reads) expect(r.otherReads).toBeGreaterThan(best.otherReads);
      }
      expect(cdcl(n, cs, opts)).toEqual(r);
      flips += r.walkFlips;
    }
    expect(flips).toBeGreaterThan(0);
  });

  it("random batch (100 variables, ratio 4.26, 20 seeds) with restarts: no rephasing target beats plain phase saving at a reset every 4 restarts; the walk reads 2,768,955 against 2,569,175", { timeout: 60000 }, () => {
    const by = Object.fromEntries(cdclRephaseBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1)).map((x) => [x.scope, x]));
    expect([by.none.reads, by.all.reads, by["rephase-true"].reads, by["rephase-best"].reads, by["rephase-walk"].reads]).toEqual([2809009, 2569175, 2723440, 2756876, 2768955]);
    expect(Object.values(by).every((x) => x.solved === 20)).toBe(true);
    expect(by["rephase-walk"].walkFlips).toBe(2400);
  });
});

describe("partial restarts", () => {
  it("stay sound, keep no levels without restarts, and full restarts are the same as before", () => {
    let kept = 0;
    for (let k = 0; k < 80; k++) {
      const n = 6 + (k % 9);
      const cs = random3Sat(n, Math.round(n * 4.2), 4100 + k);
      for (const phaseSaving of [false, true]) {
        const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving, restarts: true, restartUnit: 1, restartReuse: true });
        expect(r.sat).toBe(brute(n, cs));
        if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
        kept += r.reusedLevels;
        expect(cdcl(n, cs, { watched: true, heap: true, phaseSaving, restartReuse: true }).reusedLevels).toBe(0);
        expect(cdcl(n, cs, { watched: true, heap: true, phaseSaving, restarts: true, restartUnit: 1 }).reusedLevels).toBe(0);
      }
    }
    expect(kept).toBeGreaterThan(0);
  });

  it("robot and random batch: a few per cent either way (robot 299,442 against 289,599 without phase saving, 356,234 against 362,967 with it)", { timeout: 60000 }, () => {
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const by = Object.fromEntries(cdclChoice({ source: src, maxHorizon: 14 }, true).scopes!.map((x) => [x.scope, x.reads]));
    expect([by["reuse-none"], by.none, by["reuse-all"], by.all]).toEqual([299442, 289599, 356234, 362967]);
    const rb = Object.fromEntries(cdclRephaseBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1)).map((x) => [x.scope, x.reads]));
    expect([rb["reuse-none"], rb.none, rb["reuse-all"], rb.all]).toEqual([2886641, 2809009, 2610041, 2569175]);
  });
});

describe("phase saving for recent conflict variables only", () => {
  it("stays sound, and does nothing when phase saving is off", () => {
    for (let k = 0; k < 60; k++) {
      const n = 6 + (k % 9);
      const cs = random3Sat(n, Math.round(n * 4.2), 5100 + k);
      const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, phaseRecent: 2 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      const off = cdcl(n, cs, { watched: true, heap: true, restarts: true, restartUnit: 1 });
      expect(cdcl(n, cs, { watched: true, heap: true, restarts: true, restartUnit: 1, phaseRecent: 2 })).toEqual(off);
    }
  });

  it("with restarts, the last 8 conflicts keep phase saving's gain on the random batch (2,572,435 against 2,569,175) and lose most of its cost on the robot (296,851 against 289,599 off and 362,967 on)", { timeout: 60000 }, () => {
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const by = Object.fromEntries(cdclChoice({ source: src, maxHorizon: 14 }, true).scopes!.map((x) => [x.scope, x.reads]));
    expect([by["recent-8"], by["recent-64"], by.none, by.all]).toEqual([296851, 362967, 289599, 362967]);
    const rb = Object.fromEntries(cdclRephaseBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1)).map((x) => [x.scope, x.reads]));
    expect([rb["recent-8"], rb["recent-64"], rb.all, rb.none]).toEqual([2572435, 2569186, 2569175, 2809009]);
    // without restarts the short window hurts the robot
    const nr = Object.fromEntries(cdclChoice({ source: src, maxHorizon: 14 }, false).scopes!.map((x) => [x.scope, x.reads]));
    expect([nr["recent-8"], nr.all, nr.none]).toEqual([763809, 711992, 571737]);
  });

  it("VSIDS decay: 0.95 is the default; the phase rule that wins changes with the decay on the robot and the random batch", { timeout: 120000 }, () => {
    for (let k = 0; k < 30; k++) {
      const n = 8 + (k % 7);
      const cs = random3Sat(n, Math.round(n * 4.2), 7300 + k);
      expect(cdcl(n, cs, { watched: true, heap: true, restarts: true, restartUnit: 1, decay: 0.95 })).toEqual(cdcl(n, cs, { watched: true, heap: true, restarts: true, restartUnit: 1 }));
      for (const decay of [0.8, 0.99, 1]) {
        const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, decay });
        expect(r.sat).toBe(brute(n, cs));
        if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      }
    }
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const winners = (all: { decay: number | "probe" | "race"; phase: string; reads: number }[]) => {
      const ds = all.filter((x) => typeof x.decay === "number");
      return [...new Set(ds.map((x) => x.decay))].map((d) => ds.filter((x) => x.decay === d).reduce((w, x) => (x.reads < w.reads ? x : w)).phase);
    };
    const rr = cdclChoice({ source: src, maxHorizon: 14 }, true).decays;
    expect(rr.filter((x) => x.decay === 0.95).map((x) => x.reads)).toEqual([289599, 362967, 269214]);
    expect(winners(rr)).toEqual(["actions", "actions", "actions", "none"]);
    expect(winners(cdclChoice({ source: src, maxHorizon: 14 }, false).decays)).toEqual(["actions", "all", "none", "all"]);
    const rand = cdclDecayBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1), true);
    expect(rand.filter((x) => x.decay === 0.95).map((x) => x.reads)).toEqual([2809009, 2569175]);
    expect(winners(rand)).toEqual(["all", "none", "all", "all"]);
    expect(rand.every((x) => x.solved === 20)).toBe(true);
  });

  it("choosing the decay by a 100-conflict probe at each decay stays correct but reads 1.7–4 times as much as the fixed 0.95", { timeout: 120000 }, () => {
    for (let k = 0; k < 40; k++) {
      const n = 8 + (k % 7);
      const cs = random3Sat(n, Math.round(n * 4.2), 9100 + k);
      const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, decayProbe: 3 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      expect([0.8, 0.9, 0.95, 0.99]).toContain(r.probeDecay);
      // the probes' reads are part of the total
      expect(r.reads + r.otherReads).toBeGreaterThanOrEqual(r.probeReads!);
    }
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const probe = cdclChoice({ source: src, maxHorizon: 14 }, true).decays.filter((x) => x.decay === "probe");
    expect(probe.map((x) => x.reads)).toEqual([888043, 1209202, 867573]);
    const rand = cdclDecayBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1), true, 100000, 100).filter((x) => x.decay === "probe");
    expect(rand.map((x) => x.reads)).toEqual([5166485, 4981083]);
    expect(rand.every((x) => x.solved === 20)).toBe(true);
  });

  it("racing the four decays side by side stays correct and costs about 3.4–4 times the fixed 0.95", { timeout: 180000 }, () => {
    for (let k = 0; k < 40; k++) {
      const n = 8 + (k % 7);
      const cs = random3Sat(n, Math.round(n * 4.2), 9500 + k);
      const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, decayRace: true });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
      // the winner finished with the fewest conflicts of the four
      const own = [0.8, 0.9, 0.95, 0.99].map((decay) => cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 1, decay }).conflicts);
      expect(own[[0.8, 0.9, 0.95, 0.99].indexOf(r.probeDecay!)]).toBe(Math.min(...own));
    }
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    expect(cdclChoice({ source: src, maxHorizon: 14 }, true).decays.filter((x) => x.decay === "race").map((x) => x.reads)).toEqual([1063882, 1346509, 1016489]);
    const rand = cdclDecayBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1), true, 100000, undefined, true).filter((x) => x.decay === "race");
    expect(rand.map((x) => x.reads)).toEqual([8920239, 8593565]);
  });

  it("restart schedules: with Luby × 16, phase saving on all variables is cheapest on the robot (261,015), while rarer restarts make no phase saving win", { timeout: 180000 }, () => {
    for (let k = 0; k < 30; k++) {
      const n = 8 + (k % 7);
      const cs = random3Sat(n, Math.round(n * 4.2), 9900 + k);
      const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartUnit: 2, restartGeometric: 1.5 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
    }
    // geometric restarts grow: fewer restarts than Luby with the same unit on a long run
    const cs = random3Sat(100, 426, 3);
    const g = cdcl(100, cs, { watched: true, keepLearned: 0, heap: true, restarts: true, restartUnit: 32, restartGeometric: 1.2 });
    const l = cdcl(100, cs, { watched: true, keepLearned: 0, heap: true, restarts: true, restartUnit: 32 });
    expect(g.restarts / g.conflicts).toBeLessThan(l.restarts / l.conflicts);
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const sc = cdclChoice({ source: src, maxHorizon: 14 }, true).schedules;
    const at = (id: string, ph: string) => sc.find((x) => x.schedule === id && x.phase === ph)!.reads;
    expect([at("luby-16", "none"), at("luby-16", "all"), at("luby-16", "actions")]).toEqual([320029, 261015, 264217]);
    // the default schedule reproduces the scope rows measured with restarts
    expect([at("luby-32", "none"), at("luby-32", "all"), at("luby-32", "actions")]).toEqual([289599, 362967, 269214]);
    expect([at("luby-100", "none"), at("luby-400", "none")]).toEqual([387445, 571737]);
    const rand = cdclRestartBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1));
    expect(rand.filter((x) => x.schedule === "luby-16").map((x) => x.reads)).toEqual([2950863, 2393974]);
    expect(rand.filter((x) => x.schedule === "luby-32").map((x) => x.reads)).toEqual([2809009, 2569175]);
    expect(rand.every((x) => x.solved === 20)).toBe(true);
  });

  it("action-only phase saving limited to recent conflicts never beats action-only phase saving on the planning encodings", { timeout: 120000 }, () => {
    const cases: [SatSource, boolean, number, number, number][] = [
      // source, restarts, actions, actions-recent-8, actions-recent-64
      [{ cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } }, true, 269214, 293436, 269214],
      [{ cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } }, false, 707046, 707046, 707046],
      [{ cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } }, true, 48967, 48967, 48967],
      [{ cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } }, false, 47536, 47536, 47536],
    ];
    for (const [source, restarts, actions, a8, a64] of cases) {
      const by = Object.fromEntries(cdclChoice({ source, maxHorizon: 14 }, restarts).scopes!.map((x) => [x.scope, x.reads]));
      expect([by.actions, by["actions-recent-8"], by["actions-recent-64"]]).toEqual([actions, a8, a64]);
      expect(Math.min(by["actions-recent-8"], by["actions-recent-64"])).toBeGreaterThanOrEqual(by.actions);
    }
  });
});

describe("adaptive (glucose-style) restarts", () => {
  it("are sound, barely fire at factor 0.8 on short runs, and the eager version's batch win does not hold on held-out seeds", { timeout: 300000 }, () => {
    for (let k = 0; k < 30; k++) {
      const n = 8 + (k % 7);
      const cs = random3Sat(n, Math.round(n * 4.2), 9800 + k);
      const r = cdcl(n, cs, { watched: true, heap: true, phaseSaving: true, restarts: true, restartGlucose: 1, restartWindow: 4 });
      expect(r.sat).toBe(brute(n, cs));
      if (r.sat) expect(satisfies(r.model!, cs)).toBe(true);
    }
    const src = { cfg: { domain: "gripper" as const, blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } };
    const sc = cdclChoice({ source: src, maxHorizon: 14 }, true).schedules;
    const row = (id: string, ph: string) => sc.find((x) => x.schedule === id && x.phase === ph)!;
    // the usual factor never restarts on the robot's horizons
    for (const ph of ["none", "all", "actions"]) expect(row("glucose-0.8", ph).restarts).toBe(0);
    expect([row("glucose-1-w20", "none").reads, row("glucose-1-w20", "all").reads, row("glucose-1-w20", "actions").reads]).toEqual([351252, 413319, 310589]);
    // no adaptive row beats Luby × 16 with phase saving on all variables on the robot
    expect(Math.min(...sc.filter((x) => x.schedule.startsWith("glucose")).map((x) => x.reads))).toBeGreaterThan(row("luby-16", "all").reads);
    const rs = cdclChoice({ random: { n: 100, ratio: 4.26, seeds: Array.from({ length: 20 }, (_, i) => i + 1) } }, true).schedules;
    const best = rs.reduce((b, x) => (x.reads < b.reads ? x : b));
    expect([best.schedule, best.phase, best.reads]).toEqual(["glucose-1-w20", "all", 2183173]);
    // on seeds 21–40 the batch winner falls behind and geometric restarts with phase saving lead
    const held = [...rs].sort((a, b) => a.heldOutReads! - b.heldOutReads!);
    expect([held[0].schedule, held[0].phase, held[0].heldOutReads]).toEqual(["geometric-32x1.2", "all", 2845064]);
    expect(held.indexOf(best) + 1).toBeGreaterThan(5);
    expect(rs.filter((x) => x.schedule === "glucose-0.8").reduce((a, x) => a + x.restarts, 0)).toBe(1);
  });
});

describe("which restart settings differ reliably from the default", () => {
  it("on 100 formulas only Luby × 16 with phase saving is reliably cheaper, and the two settings that hardly restart are reliably dearer", { timeout: 300000 }, () => {
    const rows = cdclRestartReliability(100, 4.26, Array.from({ length: 100 }, (_, i) => i + 1));
    expect(rows).toHaveLength(14);
    const def = rows.find((r) => r.verdict === "default")!;
    expect([def.schedule, def.phase, def.ratio, def.lo, def.hi]).toEqual(["luby-32", "none", 1, 1, 1]);
    for (const r of rows) expect(r.lo).toBeLessThanOrEqual(r.hi);
    expect(rows.filter((r) => r.verdict === "cheaper").map((r) => `${r.schedule}|${r.phase}`)).toEqual(["luby-16|all"]);
    expect(rows.filter((r) => r.verdict === "dearer").map((r) => `${r.schedule}|${r.phase}`)).toEqual(["luby-400|none", "glucose-0.8|none"]);
    expect(round(rows.find((r) => r.schedule === "luby-16" && r.phase === "all")!.ratio, 3)).toBe(0.836);
    // the first 20 formulas are the restart batch: the same totals
    const first20 = cdclRestartReliability(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1));
    const batch = cdclRestartBatch(100, 4.26, Array.from({ length: 20 }, (_, i) => i + 1));
    expect(first20.map((r) => r.reads)).toEqual(batch.map((r) => r.reads));
  });
});

describe("does the restart result carry over to planning formulas", () => {
  it("the paired ratio interval is exact on constant ratios and brackets the geometric mean", () => {
    expect(ratioInterval([2, 4, 8], [1, 2, 4])).toEqual({ ratio: 2, lo: 2, hi: 2 });
    const r = ratioInterval([1, 4], [2, 2]);
    expect(r.ratio).toBeCloseTo(Math.sqrt(0.5 * 2), 10);
    expect(r.lo).toBeLessThanOrEqual(r.ratio);
    expect(r.hi).toBeGreaterThanOrEqual(r.ratio);
  });

  it("Luby × 16 with phase saving is reliably cheaper on the robot but reliably dearer on towers and road", { timeout: 300000 }, () => {
    const rows = planRestartCheck(Array.from({ length: 30 }, (_, i) => i + 1));
    const v = (cell: string, s: string) => rows.find((r) => r.cell === cell && r.setting === s)!;
    expect(["robot-3", "robot-4", "towers-5", "road-5"].map((c) => v(c, "luby-16-all").verdict)).toEqual(["cheaper", "cheaper", "dearer", "dearer"]);
    expect(["robot-3", "robot-4", "towers-5", "road-5"].map((c) => round(v(c, "luby-16-all").ratio, 3))).toEqual([0.918, 0.904, 1.089, 1.26]);
    // phase saving alone: helps the robot, hurts the road
    expect([v("robot-3", "luby-32-all").verdict, v("road-5", "luby-32-all").verdict]).toEqual(["cheaper", "dearer"]);
  });
});

describe("per-family choice of CDCL settings", () => {
  it("picked on instances 1–15, the per-family setting is reliably cheaper on 16–30 only on the robot with 4 balls; the global pick nowhere", { timeout: 300000 }, () => {
    const r = planRestartSelection(Array.from({ length: 15 }, (_, i) => i + 1), Array.from({ length: 15 }, (_, i) => i + 16));
    expect(r.global).toBe("luby-32-all");
    expect(r.rows.map((x) => x.picked)).toEqual(["luby-32-all", "luby-16-all", "luby-32-all", "default"]);
    expect(r.rows.filter((x) => x.test.hi < 1).map((x) => x.cell)).toEqual(["robot-4"]);
    expect(r.rows.filter((x) => x.globalTest.hi < 1)).toHaveLength(0);
    // a pick of the default tests as exactly the default
    expect(r.rows[3].test).toEqual({ ratio: 1, lo: 1, hi: 1 });
    // resampling the training instances: only the robot with 3 balls has a steady pick
    expect(r.rows.map((x) => round(x.pickShare[x.picked], 2))).toEqual([0.86, 0.39, 0.51, 0.82]);
    for (const x of r.rows) expect(Object.values(x.pickShare).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });

  it("with 30 training instances both robot families are reliably cheaper, and the towers and road stay coin flips", { timeout: 300000 }, () => {
    const r = planRestartSelection(Array.from({ length: 30 }, (_, i) => i + 1), Array.from({ length: 30 }, (_, i) => i + 31));
    expect(r.rows.map((x) => x.picked)).toEqual(["luby-16-all", "luby-16-all", "default", "luby-16-none"]);
    expect(r.rows.filter((x) => x.test.hi < 1).map((x) => x.cell)).toEqual(["robot-3", "robot-4"]);
    expect(r.rows.map((x) => round(x.pickShare[x.picked], 2))).toEqual([0.63, 0.77, 0.48, 0.53]);
    // the one global pick is reliably dearer on road
    expect(r.rows[3].globalTest.lo).toBeGreaterThan(1);
  });
});

describe("a powered, pre-registered test of the per-family CDCL pick", () => {
  it("the sample size formula matches a hand calculation and quadruples when the effect halves", () => {
    // ((1.96 + 0.84) × 0.2 / 0.1)² = 5.6² ≈ 31.4 → 32
    expect(ratioTestSize(-0.1, 0.2)).toBe(32);
    expect(ratioTestSize(-0.05, 0.2)).toBe(126);
    expect(ratioTestSize(-1, 0.1)).toBe(10);
    expect(ratioTestSize(0, 0.2)).toBe(400);
  });

  it("on the robot with 4 balls the pilot asks for 25 instances and the pick stays reliably cheaper on 61–85, winning 15 and losing 10", { timeout: 300000 }, () => {
    const r = planRestartPowered("robot-4");
    expect(r.picked).toBe("luby-16-all");
    expect(round(r.pilot.ratio, 3)).toBe(0.909);
    expect(r.pilot.hi).toBeLessThan(1);
    expect([r.need, r.needHalf]).toEqual([25, 99]);
    expect(r.testSeeds).toEqual([61, 85]);
    expect(round(r.test.ratio, 3)).toBe(0.928);
    expect(r.test.hi).toBeLessThan(1);
    expect([r.cheaper, r.dearer]).toEqual([15, 10]);
    expect(r.signP).toBeGreaterThan(0.4);
    expect(round(r.winRatio, 2)).toBe(0.85);
    expect(r.lossRatio).toBeGreaterThan(1);
    expect(r.lossRatio).toBeLessThan(1.07);
  });

  it("the same pipeline on the robot with 3 balls asks for 16 instances, and the pick holds on 61–76, winning 10 and losing 6", { timeout: 300000 }, () => {
    const r = planRestartPowered("robot-3");
    expect(r.picked).toBe("luby-16-all");
    expect(round(r.pilot.ratio, 3)).toBe(0.921);
    expect([r.need, r.needHalf]).toEqual([16, 63]);
    expect(r.testSeeds).toEqual([61, 76]);
    expect(round(r.test.ratio, 3)).toBe(0.939);
    expect(r.test.hi).toBeLessThan(1);
    expect([r.cheaper, r.dearer]).toEqual([10, 6]);
    expect(round(r.signP, 2)).toBe(0.45);
  });

  it("the pilot alone gives the numbers a pre-registration needs, and rounding them for the notebook keeps the same size", { timeout: 300000 }, () => {
    const p = planPilot("robot-4");
    expect(p.picked).toBe("luby-16-all");
    expect(round(p.pilot.ratio, 3)).toBe(0.909);
    expect([round(p.meanLog, 3), round(p.sdLog, 3)]).toEqual([-0.095, 0.169]);
    expect([p.wins, p.losses, p.pilotN]).toEqual([18, 12, 30]);
    // the notebook's calculator sees the three-decimal values the lab prints
    expect(ratioTestSize(round(p.meanLog, 3), round(p.sdLog, 3))).toBe(ratioTestSize(p.meanLog, p.sdLog));
    expect(ratioTestSize(p.meanLog, p.sdLog)).toBe(25);
  });

  it("non-inferiority of the robot's setting on every problem: nowhere at 10%, the towers and the robot at 20%, never the road", { timeout: 300000 }, () => {
    const towers10 = planNonInferiority("towers-5", 0.1);
    expect([towers10.verdict, towers10.need, towers10.testSeeds]).toEqual(["unclear", 59, [301, 359]]);
    expect(round(towers10.test!.ratio, 3)).toBe(1.053);
    expect(towers10.test!.hi).toBeGreaterThan(1.1);
    const road10 = planNonInferiority("road-5", 0.1);
    expect([road10.verdict, road10.need, road10.test]).toEqual(["unreachable", 200, null]);
    expect(round(road10.pilot.ratio, 3)).toBe(1.128);
    const robot10 = planNonInferiority("robot-4", 0.1);
    // planned power 95%, and still the top of the 10-instance interval passes 1.1
    expect([robot10.verdict, robot10.need, round(robot10.power, 2)]).toEqual(["unclear", 10, 0.95]);
    expect(round(robot10.test!.hi, 3)).toBe(1.109);
    expect(planNonInferiority("robot-3", 0.1).verdict).toBe("better");
    const towers20 = planNonInferiority("towers-5", 0.2);
    expect([towers20.verdict, towers20.need, round(towers20.test!.ratio, 3)]).toEqual(["non-inferior", 10, 1.009]);
    expect(planNonInferiority("robot-4", 0.2).verdict).toBe("non-inferior");
    const road20 = planNonInferiority("road-5", 0.2);
    expect([road20.verdict, road20.need, round(road20.test!.ratio, 3)]).toEqual(["unclear", 197, 1.215]);
    expect(road20.test!.lo).toBeGreaterThan(1.1);
  });

  it("six disjoint 30-instance pilots on the road range from × 1.112 to × 1.343, and only half would plan a test within reach at 20%", { timeout: 300000 }, () => {
    const r = planPilotSpread("road-5", 0.2);
    expect(r.windows.map((w) => round(w.ratio, 3))).toEqual([1.128, 1.197, 1.343, 1.14, 1.133, 1.112]);
    expect(r.windows[0].seeds).toEqual([31, 60]);
    // the first window is the non-inferiority test's own pilot, with the same plan
    expect([r.windows[0].need, r.windows[0].reachable]).toEqual([197, true]);
    expect(r.windows.filter((w) => w.reachable).map((w) => w.need)).toEqual([197, 152, 90]);
    expect(r.reachableShare).toBe(0.5);
    expect(round(r.pooled.ratio, 3)).toBe(1.173);
    // the pilot the test used sits near the low end: every later window but one measured more
    expect(r.windows.slice(1).filter((w) => w.ratio > r.windows[0].ratio).length).toBe(4);
    const robot = planPilotSpread("robot-4", 0.1);
    expect([round(robot.minRatio, 3), round(robot.maxRatio, 3), robot.reachableShare]).toEqual([0.88, 0.94, 1]);
  });

  it("re-estimating the spread halfway rescues the towers at 10% and the robot, but not the road, whose effect was misjudged", { timeout: 300000 }, () => {
    const towers = planReestimate("towers-5", 0.1);
    expect([towers.planned, towers.interim, round(towers.interimSdLog, 3), towers.final]).toEqual([59, 30, 0.34, 200]);
    // the fixed plan is the non-inferiority test's own result on 301–359
    expect([towers.fixed.verdict, round(towers.fixed.ratio, 3)]).toEqual(["unclear", 1.053]);
    expect([towers.adjusted.verdict, round(towers.adjusted.ratio, 3)]).toEqual(["non-inferior", 1.001]);
    const robot = planReestimate("robot-4", 0.1);
    expect([robot.planned, robot.final, robot.fixed.verdict, robot.adjusted.verdict]).toEqual([10, 20, "unclear", "non-inferior"]);
    const road = planReestimate("road-5", 0.2);
    expect([road.planned, road.final, road.fixed.verdict, road.adjusted.verdict]).toEqual([197, 200, "unclear", "unclear"]);
    // the spread was not the problem on the road: the effect was (pilot × 1.128, final instances × 1.214)
    expect([round(Math.exp(road.pilotMeanLog), 3), round(Math.exp(road.finalMeanLog), 3)]).toEqual([1.128, 1.214]);
  });

  it("the sequential sign test with the pilot's win share stops for a majority after 47 instances (4 balls) and 39 (3 balls)", { timeout: 300000 }, () => {
    const a = planRestartSequential("robot-4", 200);
    expect([a.pilotWins, a.pilotLosses, a.p1]).toEqual([18, 12, 0.6]);
    expect([a.decision, a.stoppedAt, a.wins, a.losses, a.peek]).toEqual(["effect", 47, 33, 14, 42]);
    const b = planRestartSequential("robot-3", 200);
    expect([b.pilotWins, b.pilotLosses]).toEqual([20, 10]);
    expect([b.decision, b.stoppedAt, b.wins, b.losses, b.peek]).toEqual(["effect", 39, 27, 12, 37]);
    // the same pick and pilot as the fixed-size test
    expect(a.picked).toBe(planRestartPowered("robot-4").picked);
  });
});
