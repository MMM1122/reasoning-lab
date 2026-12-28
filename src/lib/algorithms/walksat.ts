/**
 * WalkSAT: local search for a satisfying assignment. Start from a random assignment; while some clause is false,
 * pick a false clause at random and flip one of its variables: a variable whose flip makes no true clause false
 * if there is one, otherwise a random variable of the clause with probability `noise`, else the variable whose flip
 * makes the fewest true clauses false. It can find a model quickly but can never show that none exists.
 */
import { mulberry32 } from "@/lib/random/rng";
import { dpll, random3Sat, type Clause } from "./sat";
import { PHASE_RATIOS, PHASE_SEEDS } from "./satPhase";

export interface WalkResult {
  sat: boolean;
  /** flips made (the budget when it gives up) */
  flips: number;
  /** model[v] for v = 1…n (index 0 unused); the last assignment when it gives up */
  model: boolean[];
  /** false clauses at the start and after every flip, up to `traceLimit` entries */
  trace: number[];
}

export function walksat(nVars: number, clauses: Clause[], opts: { seed?: number; noise?: number; maxFlips?: number; traceLimit?: number } = {}): WalkResult {
  const { seed = 1, noise = 0.5, maxFlips = 10000, traceLimit = 0 } = opts;
  const rng = mulberry32(seed);
  const model: boolean[] = [false];
  for (let v = 1; v <= nVars; v++) model.push(rng() < 0.5);
  // occurrences of each literal, keyed by variable and sign
  const pos: number[][] = Array.from({ length: nVars + 1 }, () => []);
  const neg: number[][] = Array.from({ length: nVars + 1 }, () => []);
  clauses.forEach((c, i) => c.forEach((l) => (l > 0 ? pos[l] : neg[-l]).push(i)));
  const isTrue = (l: number) => (l > 0 ? model[l] : !model[-l]);
  const trueCount = clauses.map((c) => c.filter(isTrue).length);
  // the false clauses, kept as a set with O(1) removal
  const falseList: number[] = [];
  const where = new Array<number>(clauses.length).fill(-1);
  const addFalse = (i: number) => {
    where[i] = falseList.length;
    falseList.push(i);
  };
  const removeFalse = (i: number) => {
    const k = where[i];
    const last = falseList.pop()!;
    if (last !== i) {
      falseList[k] = last;
      where[last] = k;
    }
    where[i] = -1;
  };
  trueCount.forEach((n, i) => n === 0 && addFalse(i));
  const trace = traceLimit > 0 ? [falseList.length] : [];
  // clauses that flipping v would make false: those where v's literal is the only true one
  const breakCount = (v: number) => (model[v] ? pos[v] : neg[v]).reduce((s, i) => s + (trueCount[i] === 1 ? 1 : 0), 0);
  const flip = (v: number) => {
    const wasTrue = model[v] ? pos[v] : neg[v];
    const nowTrue = model[v] ? neg[v] : pos[v];
    model[v] = !model[v];
    for (const i of wasTrue) if (--trueCount[i] === 0) addFalse(i);
    for (const i of nowTrue) if (trueCount[i]++ === 0) removeFalse(i);
  };
  let flips = 0;
  while (falseList.length > 0 && flips < maxFlips) {
    const c = clauses[falseList[Math.floor(rng() * falseList.length)]];
    const vars = c.map(Math.abs);
    const breaks = vars.map(breakCount);
    const least = Math.min(...breaks);
    let v: number;
    if (least > 0 && rng() < noise) v = vars[Math.floor(rng() * vars.length)];
    else {
      const best = vars.filter((_, k) => breaks[k] === least);
      v = best[Math.floor(rng() * best.length)];
    }
    flip(v);
    flips++;
    if (trace.length < traceLimit) trace.push(falseList.length);
  }
  return { sat: falseList.length === 0, flips, model, trace };
}

export const WALK_N = 40;
export const WALK_FLIPS = 10000;
export const WALK_NOISES = [0, 0.2, 0.5, 0.8] as const;

export interface WalkCell {
  ratio: number;
  m: number;
  /** formulas (of the seeds) DPLL finds satisfiable */
  satisfiable: number;
  /** formulas WalkSAT solves within the flip budget, one entry per noise level */
  solved: number[];
  /** median flips over the formulas each noise level solves (null if none) */
  medianFlips: (number | null)[];
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length;
  return k % 2 ? s[(k - 1) / 2] : (s[k / 2 - 1] + s[k / 2]) / 2;
};

/** WalkSAT at every noise level and DPLL on the phase-transition formulas (seeds 1…seeds) at one ratio. */
export function walkCell(ratio: number, n = WALK_N, seeds = PHASE_SEEDS, noises: readonly number[] = WALK_NOISES, maxFlips = WALK_FLIPS): WalkCell {
  const m = Math.round(ratio * n);
  const formulas = Array.from({ length: seeds }, (_, s) => random3Sat(n, m, s + 1));
  const satisfiable = formulas.filter((f) => dpll(n, f).sat).length;
  const runs = noises.map((p) => formulas.map((f, s) => walksat(n, f, { seed: 1000 + s, noise: p, maxFlips })));
  return { ratio, m, satisfiable, solved: runs.map((r) => r.filter((x) => x.sat).length), medianFlips: runs.map((r) => median(r.filter((x) => x.sat).map((x) => x.flips))) };
}

export const walkTable = (ratios: readonly number[] = PHASE_RATIOS, n = WALK_N) => ratios.map((r) => walkCell(r, n));
