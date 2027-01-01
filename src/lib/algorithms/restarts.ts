/**
 * Randomised restarts for backtracking (Gomes, Selman and Kautz, AAAI 1998). The same depth-first backtracking as
 * in `lds.ts` (forward checking, highest-degree-first variable order, least-constraining-value ordering) with its ties
 * broken by a random ranking: on one instance, different rankings give run lengths that can differ by orders of
 * magnitude, with a heavy tail of very long runs. A restart strategy stops a run after a cutoff and starts again with a
 * fresh ranking, so a long run is abandoned instead of being waited out.
 *
 * With a fixed cutoff c and independent runs whose length X has P(X ≤ c) = q > 0, the expected total is
 * E[total] = (E[X; X ≤ c] + (1 − q) c) / q: every attempt costs min(X, c), and about 1/q attempts are needed.
 */
import { mulberry32 } from "@/lib/random/rng";
import type { BinaryCsp } from "./breakout";
import { dfsSearch, ldsInstance } from "./lds";

/** highest degree first, ties broken by a random ranking drawn from `seed` */
export function randomisedOrder(csp: BinaryCsp, seed: number): number[] {
  const deg = Array(csp.n).fill(0);
  for (const [i, j] of csp.pairs) {
    deg[i]++;
    deg[j]++;
  }
  const rng = mulberry32(seed ^ 0x5bd1e995);
  const key = Array.from({ length: csp.n }, () => rng());
  return Array.from({ length: csp.n }, (_, i) => i).sort((a, b) => deg[b] - deg[a] || key[a] - key[b]);
}

export const RESTART_SEED = 120000;
/** tie-breaking seed of restart r on instance s */
export const restartSeed = (s: number, r: number) => RESTART_SEED + 1000 * s + r;

export type Strategy = { kind: "none" } | { kind: "fixed"; cutoff: number } | { kind: "doubling"; first: number };
export const STRATEGIES: Strategy[] = [{ kind: "none" }, { kind: "fixed", cutoff: 100 }, { kind: "fixed", cutoff: 300 }, { kind: "fixed", cutoff: 1000 }, { kind: "fixed", cutoff: 3000 }, { kind: "doubling", first: 100 }];
export const strategyKey = (st: Strategy) => (st.kind === "none" ? "none" : st.kind === "fixed" ? `fixed${st.cutoff}` : `doubling${st.first}`);
export const RESTART_BUDGET = 100000;

export interface RestartRun {
  /** nodes of every attempt, in order */
  attempts: number[];
  solved: boolean;
  total: number;
}

/** Restart depth-first backtracking on `problem` instance s until solved or the total budget is spent. */
export function restartRun(problem: string, s: number, st: Strategy, budget = RESTART_BUDGET): RestartRun {
  const { csp } = ldsInstance(problem, s);
  const attempts: number[] = [];
  let total = 0;
  for (let r = 0; total < budget; r++) {
    const cap = Math.min(budget - total, st.kind === "none" ? Infinity : st.kind === "fixed" ? st.cutoff : st.first * 2 ** r);
    const res = dfsSearch(csp, restartSeed(s, r), cap, randomisedOrder(csp, restartSeed(s, r)));
    attempts.push(res.nodes);
    total += res.nodes;
    if (res.solution) return { attempts, solved: true, total };
    if (!res.exhausted) return { attempts, solved: false, total }; // the whole tree was searched: no solution
  }
  return { attempts, solved: false, total };
}

/** Run lengths of single runs (no cutoff, up to `cap` nodes) on one instance over many tie-breaking seeds. */
export function runLengths(problem: string, s: number, runs: number, cap = RESTART_BUDGET): number[] {
  const { csp } = ldsInstance(problem, s);
  return Array.from({ length: runs }, (_, r) => {
    const res = dfsSearch(csp, restartSeed(s, r), cap, randomisedOrder(csp, restartSeed(s, r)));
    return res.solution ? res.nodes : Infinity;
  });
}

/** Expected total nodes of restarting with a fixed cutoff, for a run-length distribution given as [length, probability] pairs. */
export function expectedWithCutoff(dist: [number, number][], cutoff: number): number {
  const q = dist.filter(([x]) => x <= cutoff).reduce((t, [, p]) => t + p, 0);
  if (q === 0) return Infinity;
  const inside = dist.filter(([x]) => x <= cutoff).reduce((t, [x, p]) => t + x * p, 0);
  return (inside + (1 - q) * cutoff) / q;
}

export const RESTART_PROBLEMS = ["colour60", "colour100"];
export const RESTART_SEEDS = 30;

export interface RestartRow {
  problem: string;
  strategy: string;
  seeds: number;
  solved: number;
  /** median and mean total nodes, counting an unsolved run as the whole budget */
  median: number;
  mean: number;
  /** largest total over the solved runs */
  worst: number | null;
}

export function restartRows(seeds = RESTART_SEEDS): RestartRow[] {
  const rows: RestartRow[] = [];
  for (const problem of RESTART_PROBLEMS)
    for (const st of STRATEGIES) {
      const totals: number[] = [];
      let solved = 0;
      let worst: number | null = null;
      for (let s = 0; s < seeds; s++) {
        const r = restartRun(problem, s, st);
        if (r.solved) {
          solved++;
          worst = Math.max(worst ?? 0, r.total);
        }
        totals.push(r.solved ? r.total : RESTART_BUDGET);
      }
      const sorted = totals.slice().sort((a, b) => a - b);
      rows.push({ problem, strategy: strategyKey(st), seeds, solved, median: sorted[Math.floor((seeds - 1) / 2)], mean: Math.round(totals.reduce((a, b) => a + b, 0) / seeds), worst });
    }
  return rows;
}
