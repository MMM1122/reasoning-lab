import { describe, expect, it } from "vitest";
import { davisPutnam, dpTable, implicationChain, parseCnf, pigeonhole, reduce } from "@/lib/algorithms/dp";
import { satisfies, type Clause } from "@/lib/algorithms/sat";
import { mulberry32 } from "@/lib/random/rng";
import { DP_PRESETS, DP_RECORDED } from "@/labs/logic/DavisPutnamLab";

function bruteSat(n: number, clauses: Clause[]): boolean {
  for (let k = 0; k < 1 << n; k++) if (satisfies([false, ...Array.from({ length: n }, (_, i) => ((k >> i) & 1) === 1)], clauses)) return true;
  return false;
}

function randomCnf(seed: number): { n: number; clauses: Clause[] } {
  const rng = mulberry32(seed);
  const n = 2 + Math.floor(rng() * 7);
  const m = 1 + Math.floor(rng() * 5 * n);
  return { n, clauses: Array.from({ length: m }, () => Array.from({ length: 1 + Math.floor(rng() * 3) }, () => (1 + Math.floor(rng() * n)) * (rng() < 0.5 ? -1 : 1))) };
}

describe("Davis–Putnam variable elimination", () => {
  it("reduces a clause set: duplicates and subsumed clauses go", () => {
    expect(reduce([[1, 2], [2, 1].sort(), [1, 2, 3], [-1]])).toEqual([[-1], [1, 2]]);
  });

  it("agrees with a truth table on 300 random formulas in both orders, with models that check", () => {
    let unsat = 0;
    for (let s = 1; s <= 300; s++) {
      const { n, clauses } = randomCnf(s);
      const truth = bruteSat(n, clauses);
      if (!truth) unsat++;
      for (const order of ["given", "fewest"] as const) {
        const r = davisPutnam(n, clauses, order);
        expect(r.sat).toBe(truth);
        if (r.sat) expect(satisfies(r.model!, clauses)).toBe(true);
      }
    }
    expect(unsat).toBeGreaterThan(50);
  });

  it("each elimination removes its variable and keeps satisfiability", () => {
    for (let s = 301; s <= 400; s++) {
      const { n, clauses } = randomCnf(s);
      const truth = bruteSat(n, clauses);
      const r = davisPutnam(n, clauses, "given");
      const gone = new Set<number>();
      for (const st of r.steps) {
        gone.add(st.v);
        for (const c of st.after) for (const l of c) expect(gone.has(Math.abs(l))).toBe(false);
        expect(st.after.every((c) => c.length > 0) ? bruteSat(n, st.after) : false).toBe(truth);
        expect(st.pairs).toHaveLength(st.pos.length * st.neg.length);
      }
    }
  });

  it("refutes pigeonhole formulas and runs through an implication chain without growth", () => {
    expect(pigeonhole(3, 2)).toHaveLength(9);
    for (const order of ["given", "fewest"] as const) expect(davisPutnam(12, pigeonhole(4, 3), order).sat).toBe(false);
    const r = davisPutnam(30, implicationChain(30));
    expect([r.sat, r.resolvents, r.maxClauses]).toEqual([true, 29, 30]);
    expect(r.model!.slice(1).every(Boolean)).toBe(true);
  });

  it("stops when one elimination would exceed the cap", () => {
    const r = davisPutnam(30, pigeonhole(6, 5), "given");
    expect([r.sat, r.capped, r.steps.at(-1)!.stopped]).toEqual([null, true, true]);
    expect(davisPutnam(30, pigeonhole(6, 5), "fewest").sat).toBe(false);
  });

  it("parses the presets", () => {
    const answers = DP_PRESETS.map((p) => {
      const q = parseCnf(p.text);
      if ("error" in q) throw new Error(q.error);
      return [p.key, davisPutnam(q.names.length, q.clauses).sat, bruteSat(q.names.length, q.clauses)];
    });
    for (const [, dp, truth] of answers) expect(dp).toBe(truth);
    expect(answers.map((a) => a[1])).toEqual([true, false, false, true]);
    expect(parseCnf("a | -b, c\n!a")).toEqual({ names: ["a", "b", "c"], clauses: [[1, -2, 3], [-1]] });
    expect(parseCnf("a ∨ 1b")).toEqual({ error: "a ∨ 1b" });
  });

  it("the recorded table is what the code computes", () => {
    expect(dpTable().map((r) => [r.label, r.sat, r.of, r.given.resolvents, r.given.maxClauses, r.given.capped, r.fewest.resolvents, r.fewest.maxClauses, r.fewest.capped, r.dpllDecisions, r.agree])).toEqual(DP_RECORDED);
  }, 120000);
});
