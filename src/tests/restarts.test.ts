import { describe, expect, it } from "vitest";
import { violatedList } from "@/lib/algorithms/breakout";
import { dfsSearch, ldsInstance } from "@/lib/algorithms/lds";
import { expectedWithCutoff, randomisedOrder, restartRows, restartRun, restartSeed, runLengths, RESTART_BUDGET, STRATEGIES } from "@/lib/algorithms/restarts";
import { mulberry32 } from "@/lib/random/rng";
import { RESTART_RECORDED } from "@/labs/constraints/RestartLab";

describe("randomised restarts", () => {
  it("the expected-total formula matches a simulation of restarts", () => {
    const dist: [number, number][] = [[10, 0.2], [50, 0.3], [400, 0.4], [5000, 0.1]];
    const rng = mulberry32(7);
    const draw = () => {
      let u = rng();
      for (const [x, p] of dist) if ((u -= p) < 0) return x;
      return dist[dist.length - 1][0];
    };
    for (const c of [10, 50, 400]) {
      let sum = 0;
      const trials = 40000;
      for (let k = 0; k < trials; k++) {
        let total = 0;
        for (;;) {
          const x = draw();
          if (x <= c) {
            total += x;
            break;
          }
          total += c;
        }
        sum += total;
      }
      expect(Math.abs(sum / trials - expectedWithCutoff(dist, c)) / expectedWithCutoff(dist, c)).toBeLessThan(0.03);
    }
    expect(expectedWithCutoff(dist, 5)).toBe(Infinity);
    // with the cutoff at the longest run there are no restarts: the plain mean
    expect(expectedWithCutoff(dist, 5000)).toBeCloseTo(10 * 0.2 + 50 * 0.3 + 400 * 0.4 + 5000 * 0.1, 9);
  });

  it("the randomised order keeps highest degree first and only reorders ties", () => {
    const { csp } = ldsInstance("colour60", 0);
    const deg = Array(csp.n).fill(0);
    for (const [i, j] of csp.pairs) (deg[i]++, deg[j]++);
    const a = randomisedOrder(csp, restartSeed(0, 0));
    const b = randomisedOrder(csp, restartSeed(0, 1));
    for (const o of [a, b]) {
      expect(o.slice().sort((x, y) => x - y)).toEqual(Array.from({ length: csp.n }, (_, i) => i));
      for (let k = 1; k < o.length; k++) expect(deg[o[k - 1]]).toBeGreaterThanOrEqual(deg[o[k]]);
    }
    expect(a).not.toEqual(b);
    expect(randomisedOrder(csp, restartSeed(0, 0))).toEqual(a);
  });

  it("attempts follow the strategy's cutoffs, and every solved run ends in a valid colouring", () => {
    for (const st of STRATEGIES)
      for (let s = 0; s < 4; s++) {
        const r = restartRun("colour100", s, st);
        expect(r.total).toBe(r.attempts.reduce((a, b) => a + b, 0));
        expect(r.total).toBeLessThanOrEqual(RESTART_BUDGET);
        r.attempts.slice(0, -1).forEach((x, k) => expect(x).toBe(st.kind === "fixed" ? st.cutoff : st.kind === "doubling" ? st.first * 2 ** k : NaN));
        if (r.solved) {
          const last = r.attempts.length - 1;
          const { csp } = ldsInstance("colour100", s);
          const res = dfsSearch(csp, restartSeed(s, last), Infinity, randomisedOrder(csp, restartSeed(s, last)));
          expect(res.nodes).toBe(r.attempts[last]);
          expect(violatedList(csp, res.solution!)).toEqual([]);
        }
      }
  });

  it("a fixed cutoff below every run on an instance never succeeds", () => {
    // instance 1 of the 100-vertex colourings: the shortest of 30 single runs takes 185 nodes
    const lengths = runLengths("colour100", 1, 30, 20000);
    const shortest = Math.min(...lengths);
    const below = Math.min(300, shortest - 1);
    const r = restartRun("colour100", 1, { kind: "fixed", cutoff: below }, 30 * below);
    expect(r.solved).toBe(false);
    expect(r.attempts).toEqual(Array(30).fill(below));
  });

  it("recorded table matches a recomputation: fixed cutoffs solve fewer, only doubling solves every 100-vertex instance", () => {
    const rows = restartRows();
    expect(rows).toEqual(RESTART_RECORDED);
    const at = (p: string, k: string) => rows.find((r) => r.problem === p && r.strategy === k)!;
    expect(at("colour100", "doubling100").solved).toBe(30);
    expect(at("colour100", "none").solved).toBe(29);
    for (const k of ["fixed100", "fixed300", "fixed1000", "fixed3000"]) expect(at("colour100", k).solved).toBeLessThan(at("colour100", "none").solved);
    expect(at("colour100", "fixed1000").solved).toBe(20);
  }, 300000);
});
